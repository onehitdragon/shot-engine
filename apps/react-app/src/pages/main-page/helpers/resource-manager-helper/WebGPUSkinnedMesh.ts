import { WebGPUHelper } from "./WebGPUHelper";
import { WebGPUMesh } from "./WebGPUMesh";
import skinnedWGSL from "../shaders/skinned-shader/skinned.wgsl?raw";

export class WebGPUSkinnedMesh{
  private _vertexOutBuffer: GPUBuffer;
  private _skinMatricesBuffer: GPUBuffer;
  private static _bindGroupLayout?: GPUBindGroupLayout;
  private _bindGroup: GPUBindGroup;
  private static _computePipeline?: GPUComputePipeline;
  public static get bindGroupLayout(){
    if(!WebGPUSkinnedMesh._bindGroupLayout){
      WebGPUSkinnedMesh._bindGroupLayout = WebGPUSkinnedMesh.createBindGroupLayout();
    }
    return WebGPUSkinnedMesh._bindGroupLayout;
  }
  public get bindGroup(){
    return this._bindGroup;
  }
  public static get computePipeline(){
    if(!WebGPUSkinnedMesh._computePipeline){
      WebGPUSkinnedMesh._computePipeline = WebGPUSkinnedMesh.createComputePipeline();
    }
    return WebGPUSkinnedMesh._computePipeline;
  }
  public get vertexOutBuffer(){
    return this._vertexOutBuffer;
  }
  constructor(webGpuMesh: WebGPUMesh, name?: string){
    const { primitive, meshBuffers, jointCount } = webGpuMesh;
    if(!meshBuffers.skinnedVertexBuffer) throw "cant create WebGPUSkinnedMesh, missing skinnedVertexBuffer";
    this._vertexOutBuffer = WebGPUHelper.createBufferWithSize(
      primitive.attribute.interleaveArray.byteLength,
      GPUBufferUsage.VERTEX | GPUBufferUsage.STORAGE,
      `${name}-skinned-vertexOut-buffer`
    );
    this._skinMatricesBuffer = WebGPUHelper.createBufferWithSize(
      jointCount * 16 * 4,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      `${name}-skinned-skinMatrices-buffer`
    );
    const device = WebGPUHelper.getInstance().device;
    this._bindGroup = device.createBindGroup({
      layout: WebGPUSkinnedMesh.bindGroupLayout,
      entries: [
        {
          binding: 0,
          resource: meshBuffers.vertexBuffer
        },
        {
          binding: 1,
          resource: meshBuffers.skinnedVertexBuffer
        },
        {
          binding: 2,
          resource: this._skinMatricesBuffer,
        },
        {
          binding: 3,
          resource: this._vertexOutBuffer,
        }
      ]
    });
  }
  private static createBindGroupLayout(){
    const device = WebGPUHelper.getInstance().device;
    return device.createBindGroupLayout({
      entries: [
        {
          binding: 0, // vertexData
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: "read-only-storage" }
        },
        {
          binding: 1, // vertexSkinnedData
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: "read-only-storage" }
        },
        {
          binding: 2, // skinMatrices
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: "read-only-storage" }
        },
        {
          binding: 3, // vertexDataOut
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: "storage" }
        }
      ]
    });
  }
  private static createComputePipeline(){
    const device = WebGPUHelper.getInstance().device;
    return device.createComputePipeline({
      layout: device.createPipelineLayout({
        bindGroupLayouts: [WebGPUSkinnedMesh.bindGroupLayout],
        immediateSize: 4
      }),
      compute: {
        module: device.createShaderModule({ code: skinnedWGSL, label: "skinned-compute-shader" }),
      }
    });
  }
  public writeSkinMatrices(skinMatrices: Float32Array){
    const device = WebGPUHelper.getInstance().device;
    device.queue.writeBuffer(this._skinMatricesBuffer, 0, skinMatrices);
  }
  public dispose(){
    this._vertexOutBuffer.destroy();
    this._skinMatricesBuffer.destroy();
  }
}