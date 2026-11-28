import { WebGPUHelper } from "./WebGPUHelper";
import { Mat4, Vec3 } from "@shot-engine/math";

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
  private static _bindGroupLayout?: GPUBindGroupLayout;
  private _bindGroup: GPUBindGroup;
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
      array: new Float32Array(16 + 4), // projection mat4, view mat4, position vec3
      buffer: WebGPUHelper.createBufferWithSize(
        64 + 16,
        GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        `${name}-camera-buffer`
      )
    }
    const instanceCount = 8128;
    this._instance = {
      count: instanceCount,
      array: new Float32Array((16) * instanceCount), // model mat4,
      buffer: WebGPUHelper.createBufferWithSize(
        (64) * instanceCount,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        `${name}-instance-buffer`
      )
    };
    this._bindGroup = this.createBindGroup();
  }
  private static createBindGroupLayout(){
    const device = WebGPUHelper.getInstance().device;
    return device.createBindGroupLayout({
      entries: [
        {
          binding: 0, // camera
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: {}
        },
        {
          binding: 1, // instance
          visibility: GPUShaderStage.VERTEX,
          buffer: {
            type: "read-only-storage"
          }
        }
      ]
    });
  }
  private createBindGroup(){
    const device = WebGPUHelper.getInstance().device;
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
        }
      ]
    });
  }
  public writeCamera(vpMat4: Mat4, position: Vec3){
    const { array, buffer } = this._camera;
    array.set(vpMat4.values, 0);
    array.set(position.values, 16);
    const device = WebGPUHelper.getInstance().device;
    device.queue.writeBuffer(buffer, 0, array);
  }
  public writeInstance(instanceDatas: { modelMat4: Mat4 }[]){
    if(instanceDatas.length > this._instance.count){
      console.warn(`too many instances: ${instanceDatas.length}`);
      return;
    }
    const { array, buffer } = this._instance;
    let offset = 0;
    for(const { modelMat4 } of instanceDatas){
      array.set(modelMat4.values, offset);
      offset += 16;
    }
    const device = WebGPUHelper.getInstance().device;
    device.queue.writeBuffer(buffer, 0, array, 0, instanceDatas.length * 16);
  }
  public dispose(){
    this._camera.buffer.destroy();
    this._instance.buffer.destroy();
  }
}