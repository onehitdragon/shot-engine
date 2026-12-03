import { type DirectionalLight, type Light, type PointLight, type SpotLight } from "@shot-engine/types";
import { GizmoOrbitCameraInfo } from "../../../../global-state/thunks/gizmo-orbit-camera-thunk";
import { Deg2Rad, Mat4, Vec3, Vec4 } from "@shot-engine/math";

export class LightInfo{
  private static _instance: LightInfo;
  static getInstance(){
    if(!this._instance) this._instance = new LightInfo();
    return this._instance;
  }
  private _cascadeSetting: {
    textureSize: number,
    nCas: number,
    lamda: number,
  }
  private _cascadeFrameData: {
    cascadeFar: Vec4,
    cascadeRadius: Vec4,
    cascadeVPs: Mat4[],
  }
  private _directionalLight?: { light: DirectionalLight, pos: Vec3, forward: Vec3 };
  private _spotSetting: {
    textureSize: number,
    maxSpotCount: number,
    visiableDistance: number,
  }
  private _spotFrameData: {
    spotVPs: Mat4[],
    spotViews: Mat4[],
    spotProjs: Mat4[],
  }
  private _spotLights: { light: SpotLight, pos: Vec3, forward: Vec3 }[] = [];
  private _pointLights: { light: PointLight, pos: Vec3, forward: Vec3 }[] = [];
  get cascadeSetting(){
    return this._cascadeSetting;
  }
  get cascadeFrameData(){
    return this._cascadeFrameData;
  }
  get directionalLight(){
    return this._directionalLight;
  }
  get spotLights(){
    return this._spotLights;
  }
  get spotSetting(){
    return this._spotSetting;
  }
  get spotFrameData(){
    return this._spotFrameData;
  }
  get pointLights(){
    return this._pointLights;
  }
  private constructor(){
    this._cascadeSetting = {
      textureSize: 1024,
      nCas: 4, // should fixed 4 cas
      lamda: 0.9,
    }
    this._cascadeFrameData = {
      cascadeFar: new Vec4(), // fixed 4 cas
      cascadeRadius: new Vec4(), // fixed 4 cas
      cascadeVPs: [new Mat4(), new Mat4(), new Mat4(), new Mat4()] // fixed 4 cas
    };
    this._spotSetting = {
      textureSize: 1024,
      maxSpotCount: 16,
      visiableDistance: 200
    };
    this._spotFrameData = {
      spotVPs: Array.from({ length: this._spotSetting.maxSpotCount }, () => new Mat4()),
      spotViews: Array.from({ length: this._spotSetting.maxSpotCount }, () => new Mat4()),
      spotProjs: Array.from({ length: this._spotSetting.maxSpotCount }, () => new Mat4())
    };
  }
  public addLight(light: Light, pos: Vec3, forward: Vec3){
    if(light.lightType === "DirectionalLight"){
      this._directionalLight = { light, pos, forward };
      this.buildCascadeFrameData(light, forward);
      return;
    }

    // add spot light
    const camPos = GizmoOrbitCameraInfo.getInstance().worldPos;
    const lightToCam = Vec3.Distance(camPos, pos);
    if(light.lightType === "SpotLight"){
      const { maxSpotCount, visiableDistance } = this._spotSetting;
      if(lightToCam < visiableDistance){
        if(this.spotLights.length === maxSpotCount){
          console.warn(`maxSpotLightCount: ${maxSpotCount}`);
          return;
        }
        this._spotLights.push({ light, pos, forward });
        this.buildSpotVP(this.spotLights.length - 1, light, forward, pos);
      }
      return;
    }

    // add point light
    if(light.lightType === "PointLight"){
      this._pointLights.push({ light, pos, forward });
      return;
    }
  }
  public reset(){
    this._directionalLight = undefined;
    this._pointLights = [];
    this._spotLights = [];
  }
  private buildCascadeFrameData(light: DirectionalLight, forward: Vec3){
    const { enable } = light.shadow;
    if(!enable) return;

    // split cascade
    const { textureSize, nCas, lamda } = this._cascadeSetting;
    const { near, far } = GizmoOrbitCameraInfo.getInstance().camera;
    const cascades = this.cascadeSplit(nCas, lamda, near, far);

    // set cascade frame data
    cascades.forEach((cascade, index) => {
      this.cascadeVP(index, cascade, forward, textureSize,);
    });
  }
  private cascadeSplit(nCas: number, lamda: number, near: number, far: number){
    const uniform = (i: number) => near + (far - near) * (i / nCas);
    const log = (i: number) => near * Math.pow(far / near, i / nCas);
    const cascades: { near: number, far: number }[] = [];
    let casNear = near;
    for(let i = 1; i <= nCas; i++){
      const casFar = lamda * log(i) + (1 - lamda) * uniform(i);
      cascades.push({ near: casNear, far: casFar });
      casNear = casFar;
    }
    return cascades;
  }
  private cascadeVP(
    index: number,
    cascade: { near: number, far: number },
    lightDir: Vec3, shadowMapSize: number,
  ){
    // scene's camera infos
    const { fov, aspect } = GizmoOrbitCameraInfo.getInstance().camera;
    const viewMat4 = GizmoOrbitCameraInfo.getInstance().viewMat4;

    // calc the invertVP cascade
    const cascadeProj = Mat4.PerspectiveZO(new Mat4(), fov, aspect, cascade.near, cascade.far);
    Mat4.Multiply(cascadeProj, cascadeProj, viewMat4);
    Mat4.Invert(cascadeProj, cascadeProj);
    const invertVP = cascadeProj;

    // ndc points to world points + calc world center and radius
    const points = [
      Vec3.FromValues(-1,-1,0), // near
      Vec3.FromValues(1,-1,0),
      Vec3.FromValues(-1,1,0),
      Vec3.FromValues(1,1,0),
      Vec3.FromValues(-1,-1,1), // far
      Vec3.FromValues(1,-1,1),
      Vec3.FromValues(-1,1,1),
      Vec3.FromValues(1,1,1)
    ];
    const center = Vec3.Zero(new Vec3());
    let radius = 0;
    for(const point of points){
      Vec3.TransformMat4(point, point, invertVP);
      Vec3.Add(center, center, point);
    }
    Vec3.Scale(center, center, 1 / 8); // world center
    for(const point of points){
      const dist = Vec3.Distance(center, point);
      radius = Math.max(radius, dist);
    }
    radius = Math.ceil(radius); // radius

    // calc up
    const up = Vec3.FromValues(0, 1, 0);
    if(Math.abs(Vec3.Dot(lightDir, up)) > 0.99) Vec3.Set(up, 0, 0, 1);

    const lightViewMat4 = Mat4.LookAt(new Mat4(), Vec3.FromValues(0, 0, 0), lightDir, up);
    const newCenter = Vec3.TransformMat4(center, center, lightViewMat4);
    const texelWorld = (radius * 2) / shadowMapSize;
    newCenter.values[0] = Math.round(newCenter.values[0] / texelWorld) * texelWorld;
    newCenter.values[1] = Math.round(newCenter.values[1] / texelWorld) * texelWorld;
    Mat4.Invert(lightViewMat4, lightViewMat4);
    Vec3.TransformMat4(newCenter, newCenter, lightViewMat4);

    const lightEye = new Vec3();
    Vec3.Scale(lightEye, lightDir, radius + 500);
    Vec3.Sub(lightEye, newCenter, lightEye);
    Mat4.LookAt(lightViewMat4, lightEye, newCenter, up);
    const lightProjMat4 = Mat4.OrthoZO(
      new Mat4(), -radius, radius, -radius, radius, 0.1, radius * 2 + 1000
    );

    // set value
    const { cascadeFar, cascadeRadius, cascadeVPs } = this._cascadeFrameData;
    cascadeFar.values[index] = cascade.far;
    cascadeRadius.values[index] = radius;
    Mat4.Multiply(cascadeVPs[index], lightProjMat4, lightViewMat4);

    // version 1
    // const lightViewMat4 = Mat4.LookAt(new Mat4(), Vec3.FromValues(0, 0, 0), lightDir, up);
    // const lightCenter = Vec3.TransformMat4(center, center, lightViewMat4);
    // const texelWorld = (radius * 2) / shadowMapSize;
    // lightCenter.values[0] = Math.round(lightCenter.values[0] / texelWorld) * texelWorld;
    // lightCenter.values[1] = Math.round(lightCenter.values[1] / texelWorld) * texelWorld;
    // const x = lightCenter.values[0];
    // const y = lightCenter.values[1];
    // const z = lightCenter.values[2];

    // const near = -(z + radius);
    // const far = -(z - radius);
    // const lightProjMat4 = Mat4.OrthoZO(
    //   new Mat4(),
    //   x - radius, x + radius,
    //   y - radius, y + radius,
    //   near, far,
    // );
    // Mat4.Multiply(out, lightProjMat4, lightViewMat4);
  }
  private buildSpotVP(index: number, light: SpotLight, lightDir: Vec3, pos: Vec3){
    const { radius, outerAngle } = light;
    const { spotVPs, spotViews, spotProjs } = this.spotFrameData;

    const up = Vec3.FromValues(0, 1, 0);
    if(Math.abs(Vec3.Dot(lightDir, up)) > 0.99) Vec3.Set(up, 0, 0, 1);

    const center = Vec3.Add(new Vec3(), pos, lightDir);
    const lightViewMat4 = Mat4.LookAt(spotViews[index], pos, center, up);
    const lightProjMat4 = Mat4.PerspectiveZO(spotProjs[index], outerAngle * 2 * Deg2Rad, 1, 0.1, radius);
    Mat4.Multiply(spotVPs[index], lightProjMat4, lightViewMat4);
  }
}