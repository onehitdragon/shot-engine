import { type DirectionalLight, type Light, type PointLight, type SpotLight } from "@shot-engine/types";
import { getSceneWebglContext } from "../resource-manager-helper/CanvasHelper";
import { GizmoOrbitCameraInfo } from "../../../../global-state/thunks/gizmo-orbit-camera-thunk";
import { Mat4, Vec3, Vec4 } from "@shot-engine/math";
import type { RenderNodeData } from "../../components/scene-tab/SceneRenderer";
import { WebglRenderer } from "../resource-manager-helper/WebglRenderer";

export class LightInfo{
    private static _instance: LightInfo;
    static getInstance(){
        if(!this._instance) this._instance = new LightInfo();
        return this._instance;
    }
    private _opaqueNodes: RenderNodeData[];
    private _directionalCascadeInfo: {
        nCas: number,
        lamda: number,
        cascadeFar: Vec4,
        cascadeVPs: Mat4[]
    }
    private _pointLightInfos: { light: PointLight, pos: Vec3, forward: Vec3 }[] = [];
    private _spotLightInfos: { light: SpotLight, pos: Vec3, forward: Vec3 }[] = [];
    private _directinalWebglCache: {
        mapSize?: number,
        defaultTexture: WebGLTexture,
        texture?: WebGLTexture,
        fbo?: WebGLFramebuffer
    };
    set opaqueNodes(value: RenderNodeData[]){
        this._opaqueNodes = value;
    }
    get directinalShadowMapWebglTexture(){
        return this._directinalWebglCache.texture || this._directinalWebglCache.defaultTexture;
    }
    get pointLightInfos(){
        return this._pointLightInfos;
    }
    get spotLightInfos(){
        return this._spotLightInfos;
    }
    private constructor(){
        this._opaqueNodes = [];
        this._directionalCascadeInfo = {
            nCas: 4, // fixed
            lamda: 0.9,
            cascadeFar: new Vec4(),
            cascadeVPs: [new Mat4(), new Mat4(), new Mat4(), new Mat4()]
        };
        
        this._directinalWebglCache = {
            defaultTexture: this.createDefaultTexture()
        };
    }
    public addLight(light: Light, pos: Vec3, forward: Vec3){
        if(light.lightType === "DirectionalLight"){
            this.buildDirectionalLightShadowMap(light, forward);
            const { cascadeFar, cascadeVPs } = this._directionalCascadeInfo;
            WebglRenderer.getInstance().updateCommonLights({
                directLight: {
                    color: light.color,
                    intensity: light.intensity,
                    dir: forward,
                    hasShadow: light.shadow.enable,
                    bias: light.shadow.bias,
                    normalBias: light.shadow.normalBias,
                    softShadow: light.shadow.softShadow == "smooth",
                    hasLight: true,
                },
                directShadow: {
                    cascadeFar,
                    cascadeVPs,
                }
            });
        }
        if(light.lightType === "PointLight"){
            this._pointLightInfos.push({ light, pos, forward });
        }
        if(light.lightType === "SpotLight"){
            this._spotLightInfos.push({ light, pos, forward });
        }
    }
    public reset(){
        const { cascadeFar, cascadeVPs } = this._directionalCascadeInfo;
        const vec3 = new Vec3();
        WebglRenderer.getInstance().updateCommonLights({
            directLight: {
                color: vec3,
                intensity: 0,
                dir: vec3,
                hasShadow: false,
                bias: 0,
                normalBias: 0,
                softShadow: false,
                hasLight: false,
            },
            directShadow: {
                cascadeFar,
                cascadeVPs,
            }
        });
        this._pointLightInfos = [];
        this._spotLightInfos = [];
    }
    private createDefaultTexture(){
        const gl = getSceneWebglContext();
        const defaultTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, defaultTexture);
        gl.texImage3D(
            gl.TEXTURE_2D_ARRAY, 0, gl.DEPTH_COMPONENT32F, 1, 1,
            1, 0, gl.DEPTH_COMPONENT, gl.FLOAT, null
        );
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
        return defaultTexture;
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
        out: Mat4,
        cascade: { near: number, far: number },
        lightDir: Vec3, shadowMapSize: number, zMul = 1
    ){
        // scene's camera infos
        const { fov, aspect } = GizmoOrbitCameraInfo.getInstance().camera;
        const viewMat4 = GizmoOrbitCameraInfo.getInstance().viewMat4;

        // calc the invertVP cascade
        const cascadeProj = Mat4.Perspective(new Mat4(), fov, aspect, cascade.near, cascade.far);
        Mat4.Multiply(cascadeProj, cascadeProj, viewMat4);
        Mat4.Invert(cascadeProj, cascadeProj);
        const invertVP = cascadeProj;

        // ndc points to world points + calc world center and radius
        const points = [
            Vec3.FromValues(-1,-1,-1), // near
            Vec3.FromValues(1,-1,-1),
            Vec3.FromValues(-1, 1,-1),
            Vec3.FromValues(1, 1,-1),
            Vec3.FromValues(-1,-1, 1), // far
            Vec3.FromValues(1,-1, 1),
            Vec3.FromValues(-1, 1, 1),
            Vec3.FromValues(1, 1, 1)
        ];
        const center = Vec3.Zero(new Vec3());
        let radius = 0;
        for(const point of points){
            Vec3.TransformMat4(point, point, invertVP);
            Vec3.Add(center, center, point);
        }
        Vec3.Scale(center, center, 1 / 8); // world center
        for (const point of points) {
            const dist = Vec3.Distance(center, point);
            radius = Math.max(radius, dist);
        }
        radius = Math.ceil(radius); // radius

        //
        const lightEye = new Vec3();
        Vec3.Scale(lightEye, lightDir, radius); // lightDir * radius
        Vec3.Sub(lightEye, center, lightEye); // center - lightDir * radius
        const up = Vec3.FromValues(0, 1, 0);
        if(Math.abs(Vec3.Dot(lightDir, up)) > 0.99) Vec3.Set(up, 0, 0, 1);
        const lightViewMat4 = new Mat4();
        const lightProjMat4 = new Mat4();
        Mat4.LookAt(lightViewMat4, lightEye, center, up);
        Mat4.OrthoNO(lightProjMat4, -radius, radius, -radius, radius, 0, radius * 2);

        return Mat4.Multiply(out, lightProjMat4, lightViewMat4);

        


        // const texelPerWorld = shadowMapSize / (radius * 2);
        // const scaleMat4 = Mat4.FromScaling(new Mat4(), Vec3.FromValues(texelPerWorld,texelPerWorld,texelPerWorld));
        // const lookAtBase = Mat4.LookAt(new Mat4(), Vec3.Zero(new Vec3()), Vec3.Scale(new Vec3(), lightDir, -1), Vec3.FromValues(0, 1, 0));
        // const lookAt = Mat4.Multiply(new Mat4(), scaleMat4, lookAtBase);
        // Vec3.TransformMat4(center, center, lookAt);
        // center.values[0] = Math.floor(center.values[0]);
        // center.values[1] = Math.floor(center.values[1]);
        // Mat4.Invert(lookAt, lookAt);
        // Vec3.TransformMat4(center, center, lookAt);

        // let lightPos = Vec3.Sub(new Vec3(), center, Vec3.Scale(new Vec3(), lightDir, 0.001));
        // let lightViewMat4 = Mat4.LookAt(new Mat4(), lightPos, center, up);

        // const lightClipMat4 = Mat4.Ortho(new Mat4(), -radius, radius, -radius, radius, -radius * zMul, radius);
        // const lightVPMat4 = Mat4.Multiply(new Mat4(), lightClipMat4, lightViewMat4);
        // return lightVPMat4;
    }
    private buildDirectionalLightShadowMap(
        light: DirectionalLight, forward: Vec3
    ){
        const { enable, mapSize } = light.shadow;
        if(!enable) return;

        // prepare data
        const { nCas, lamda, cascadeFar, cascadeVPs } = this._directionalCascadeInfo;
        const { near } = GizmoOrbitCameraInfo.getInstance().camera;
        const cacades = this.cascadeSplit(nCas, lamda, near, 200);
        cacades.forEach((cacade, index) => {
            cascadeFar.values[index] = cacade.far;
            this.cascadeVP(cascadeVPs[index], cacade, forward, mapSize, 1);
        });

        // prepera render
        const gl = getSceneWebglContext();
        const [,,sceneWidth, sceneHeight] = gl.getParameter(gl.VIEWPORT) as [number, number, number, number];
        // delete prev texture
        if(
            this._directinalWebglCache.texture &&
            this._directinalWebglCache.mapSize !== mapSize
        ){
            gl.deleteTexture(this._directinalWebglCache.texture);
            this._directinalWebglCache.texture = undefined;
        }
        // try create texture
        let depthMapTexture = this._directinalWebglCache.texture;
        if(!depthMapTexture){
            // cache
            depthMapTexture = gl.createTexture();
            this._directinalWebglCache.texture = depthMapTexture;
            this._directinalWebglCache.mapSize = mapSize;

            // create
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, depthMapTexture);
            gl.texImage3D(
                gl.TEXTURE_2D_ARRAY, 0, gl.DEPTH_COMPONENT32F, mapSize, mapSize,
                nCas, 0, gl.DEPTH_COMPONENT, gl.FLOAT, null
            );
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
        }
        // try create fbo
        let depthMapFBO = this._directinalWebglCache.fbo;
        if(!depthMapFBO){
            // cache
            depthMapFBO = gl.createFramebuffer();
            this._directinalWebglCache.fbo = depthMapFBO;

            // create
            gl.bindFramebuffer(gl.FRAMEBUFFER, depthMapFBO);
            gl.drawBuffers([gl.NONE]);
            gl.readBuffer(gl.NONE);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }
        // program
        gl.viewport(0, 0, mapSize, mapSize);
        gl.bindFramebuffer(gl.FRAMEBUFFER, depthMapFBO);
        for(let i = 0; i < nCas; i++){
            gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, depthMapTexture, 0, i);
            gl.clear(gl.DEPTH_BUFFER_BIT);
            this.renderNodes(cascadeVPs[i]);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, sceneWidth, sceneHeight); // reset viewport
    }
    private renderNodes(lightVPMat4: Mat4){
        for(const renderNodeData of this._opaqueNodes){
            WebglRenderer.getInstance().renderShadow(renderNodeData, lightVPMat4);
        }
    }
}