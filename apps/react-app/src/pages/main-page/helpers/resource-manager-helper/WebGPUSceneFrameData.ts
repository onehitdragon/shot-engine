import { LightInfo } from "../asset-cache/LightInfo";
import { WebGPUCSM } from "./WebGPUCSM";
import { WebGPUHelper } from "./WebGPUHelper";
import { Deg2Rad, Mat3, Mat4, Vec3 } from "@shot-engine/math";
import { WebGPUSpotLight } from "./WebGPUSpotLight";

export class WebGPUSceneFrameData{
  private _camera: {
    array: Float32Array,
    buffer: GPUBuffer,
  }
  private _instance: {
    count: number,
    array: Float32Array,
    buffer: GPUBuffer,
  }
  private _light: {
    array: Uint8Array,
    buffer: GPUBuffer,
  }
  private static _instanceBindGroupLayout?: GPUBindGroupLayout;
  private _instanceBindGroup: GPUBindGroup;
  private static _cameraBindGroupLayout?: GPUBindGroupLayout;
  private _cameraBindGroup: GPUBindGroup;
  private static _bindGroupLayout?: GPUBindGroupLayout;
  private _bindGroup: GPUBindGroup;
  public static get instanceGroupLayout(){
    if(!WebGPUSceneFrameData._instanceBindGroupLayout){
      WebGPUSceneFrameData._instanceBindGroupLayout = WebGPUSceneFrameData.createInstanceBindGroupLayout();
    }
    return WebGPUSceneFrameData._instanceBindGroupLayout;
  }
  public get instanceBindGroup(){
    return this._instanceBindGroup;
  }
  public static get cameraGroupLayout(){
    if(!WebGPUSceneFrameData._cameraBindGroupLayout){
      WebGPUSceneFrameData._cameraBindGroupLayout = WebGPUSceneFrameData.createCameraBindGroupLayout();
    }
    return WebGPUSceneFrameData._cameraBindGroupLayout;
  }
  public get cameraBindGroup(){
    return this._cameraBindGroup;
  }
  public static get bindGroupLayout(){
    if(!WebGPUSceneFrameData._bindGroupLayout){
      WebGPUSceneFrameData._bindGroupLayout = WebGPUSceneFrameData.createBindGroupLayout();
    }
    return WebGPUSceneFrameData._bindGroupLayout;
  }
  public get bindGroup(){
    return this._bindGroup;
  }
  constructor(name?: string){
    this._camera = {
      array: new Float32Array(16 + 16 + 16 + 4), // vp mat4, proj mat4, view mat4, position vec3
      buffer: WebGPUHelper.createBufferWithSize(
        64 + 64 + 64 + 16,
        GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        `${name}-camera-buffer`
      )
    }
    const instanceCount = 8128;
    this._instance = {
      count: instanceCount,
      array: new Float32Array((16 + 12) * instanceCount), // model mat4, normal mat3
      buffer: WebGPUHelper.createBufferWithSize(
        (64 + 48) * instanceCount,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        `${name}-instance-buffer`
      )
    };
    this._light = {
      array: new Uint8Array(
        336 + 256 * 16 + 16
      ), // 320 directLight 128 * 16 spotLights 16 spotLightCount
      buffer: WebGPUHelper.createBufferWithSize(
        336 + 256 * 16 + 16,
        GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        `${name}-light-buffer`
      )
    };
    this._instanceBindGroup = this.createInstanceBindGroup();
    this._cameraBindGroup = this.createCameraBindGroup();
    this._bindGroup = this.createBindGroup();
  }
  private static createInstanceBindGroupLayout(){
    const device = WebGPUHelper.getInstance().device;
    return device.createBindGroupLayout({
      entries: [
        {
          binding: 0, // instance
          visibility: GPUShaderStage.VERTEX,
          buffer: {
            type: "read-only-storage"
          }
        },
      ]
    });
  }
  private createInstanceBindGroup(){
    const device = WebGPUHelper.getInstance().device;
    return device.createBindGroup({
      layout: WebGPUSceneFrameData.instanceGroupLayout,
      entries: [
        {
          binding: 0, // instance
          resource: {
            buffer: this._instance.buffer
          }
        },
      ]
    });
  }
  private static createCameraBindGroupLayout(){
    const device = WebGPUHelper.getInstance().device;
    return device.createBindGroupLayout({
      entries: [
        {
          binding: 0, // camera
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: {
            type: "uniform"
          }
        },
      ]
    });
  }
  private createCameraBindGroup(){
    const device = WebGPUHelper.getInstance().device;
    return device.createBindGroup({
      layout: WebGPUSceneFrameData.cameraGroupLayout,
      entries: [
        {
          binding: 0, // camera
          resource: {
            buffer: this._camera.buffer
          }
        },
      ]
    });
  }
  private static createBindGroupLayout(){
    const device = WebGPUHelper.getInstance().device;
    return device.createBindGroupLayout({
      entries: [
        {
          binding: 0, // camera
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: {
            type: "uniform"
          }
        },
        {
          binding: 1, // instance
          visibility: GPUShaderStage.VERTEX,
          buffer: {
            type: "read-only-storage"
          }
        },
        {
          binding: 2, // light
          visibility: GPUShaderStage.FRAGMENT,
          buffer: {
            type: "uniform"
          }
        },
        {
          binding: 3, // direct shadow texture
          visibility: GPUShaderStage.FRAGMENT,
          texture: {
            sampleType: "depth",
            viewDimension: "2d-array"
          }
        },
        {
          binding: 4, // direct shadow sampler
          visibility: GPUShaderStage.FRAGMENT,
          sampler: {
            type: "comparison"
          }
        },
        {
          binding: 5, // spot shadow texture
          visibility: GPUShaderStage.FRAGMENT,
          texture: {
            sampleType: "depth",
            viewDimension: "2d-array"
          }
        },
        {
          binding: 6, // spot shadow sampler
          visibility: GPUShaderStage.FRAGMENT,
          sampler: {
            type: "comparison"
          }
        },
      ]
    });
  }
  private createBindGroup(){
    const device = WebGPUHelper.getInstance().device;
    const gpuCSM = WebGPUCSM.getInstance();
    const gpuSpot = WebGPUSpotLight.getInstance();
    return device.createBindGroup({
      layout: WebGPUSceneFrameData.bindGroupLayout,
      entries: [
        {
          binding: 0, // camera
          resource: {
            buffer: this._camera.buffer
          }
        },
        {
          binding: 1, // instance
          resource: {
            buffer: this._instance.buffer
          }
        },
        {
          binding: 2, // light
          resource: {
            buffer: this._light.buffer
          }
        },
        {
          binding: 3, // direct shadow texture
          resource: gpuCSM.webGpuResource.textureArrayView
        },
        {
          binding: 4, // direct shadow sampler
          resource: gpuCSM.webGpuResource.textureSampler
        },
        {
          binding: 5, // spot shadow texture
          resource: gpuSpot.webGpuResource.textureArrayView
        },
        {
          binding: 6, // spot shadow sampler
          resource: gpuSpot.webGpuResource.textureSampler
        }
      ]
    });
  }
  public writeCamera(vpMat4: Mat4, projMat4: Mat4, viewMat4: Mat4, position: Vec3){
    const { array, buffer } = this._camera;
    array.set(vpMat4.values, 0);
    array.set(projMat4.values, 16);
    array.set(viewMat4.values, 32);
    array.set(position.values, 48);
    const device = WebGPUHelper.getInstance().device;
    device.queue.writeBuffer(buffer, 0, array);
  }
  public writeInstance(instanceDatas: { modelMat4: Mat4, normalMat3: Mat3 }[]){
    if(instanceDatas.length > this._instance.count){
      console.warn(`too many instances: ${instanceDatas.length}`);
      return;
    }
    const { array, buffer } = this._instance;
    let offset = 0;
    for(const { modelMat4, normalMat3 } of instanceDatas){
      array.set(modelMat4.values, offset);
      offset += 16;
      array[offset + 0] = normalMat3.values[0];
      array[offset + 1] = normalMat3.values[1];
      array[offset + 2] = normalMat3.values[2];
      array[offset + 3] = 0; // padding
      array[offset + 4] = normalMat3.values[3];
      array[offset + 5] = normalMat3.values[4];
      array[offset + 6] = normalMat3.values[5];
      array[offset + 7] = 0; // padding
      array[offset + 8] = normalMat3.values[6];
      array[offset + 9] = normalMat3.values[7];
      array[offset + 10] = normalMat3.values[8];
      array[offset + 11] = 0; // padding
      offset += 12;
    }
    const device = WebGPUHelper.getInstance().device;
    device.queue.writeBuffer(buffer, 0, array, 0, instanceDatas.length * 28);
  }
  public writeLight(){
    const { directionalLight, cascadeFrameData } = LightInfo.getInstance();

    // write direct light
    const { array, buffer } = this._light;
    const float32View = new Float32Array(array.buffer);
    const uint32View = new Uint32Array(array.buffer);
    let offset = 0;
    if(directionalLight){
      const { light, forward } = directionalLight;
      const { color, intensity, shadow } = light;
      const { bias, normalBias } = shadow;
      const { cascadeFar, cascadeRadius, cascadeVPs } = cascadeFrameData;
      float32View.set(color.values, offset);
      offset += 3;
      float32View[offset] = intensity;
      offset += 1;
      float32View.set(forward.values, offset);
      offset += 3;
      uint32View[offset] = 1; // has light
      offset += 1;
      uint32View[offset] = shadow.enable ? 1 : 0; // has shadow
      offset += 1;
      float32View[offset] = bias;
      offset += 1;
      float32View[offset] = normalBias;
      offset += 1;
      offset += 1; // padding
      float32View.set(cascadeFar.values, offset);
      offset += 4;
      float32View.set(cascadeRadius.values, offset);
      offset += 4;
      for(let i = 0; i < 4; i++){
        float32View.set(cascadeVPs[i].values, offset);
        offset += 16;
      }
    }
    else{
      uint32View[7] = 0; // has light
      offset += 84;
    }

    // write spot lights
    const { spotLights, spotFrameData } = LightInfo.getInstance();
    const { spotVPs,spotViews, spotProjs } = spotFrameData;
    for(let i = 0; i < spotLights.length; i++){
      const { light, forward, pos } = spotLights[i];
      const { color, intensity, innerAngle, outerAngle, radius, shadow } = light;
      const { bias, normalBias } = shadow;
      float32View.set(color.values, offset);
      offset += 3;
      float32View[offset] = intensity;
      offset += 1;
      float32View.set(forward.values, offset);
      offset += 3;
      float32View[offset] = Math.cos(innerAngle * Deg2Rad);
      offset += 1;
      float32View.set(pos.values, offset);
      offset += 3;
      float32View[offset] = Math.cos(outerAngle * Deg2Rad);
      offset += 1;
      float32View[offset] = radius;
      offset += 1;
      uint32View[offset] = shadow.enable ? 1 : 0; // has shadow
      offset += 1;
      float32View[offset] = bias;
      offset += 1;
      float32View[offset] = normalBias;
      offset += 1;
      float32View.set(spotVPs[i].values, offset);
      offset += 16;
      float32View.set(spotViews[i].values, offset);
      offset += 16;
      float32View.set(spotProjs[i].values, offset);
      offset += 16;
    }
    offset = 1108;
    uint32View[offset] = spotLights.length;
    offset += 3; //padding

    // upload to gpu
    const device = WebGPUHelper.getInstance().device;
    device.queue.writeBuffer(buffer, 0, array);
  }
}