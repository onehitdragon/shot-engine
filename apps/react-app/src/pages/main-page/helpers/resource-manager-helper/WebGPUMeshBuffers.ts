import type { MeshAsset } from "@shot-engine/types";
import { WebGPUHelper } from "./WebGPUHelper";

export class WebGPUMeshBuffers{
  private _vertexBuffer: GPUBuffer;
  private _uvVertexBuffer: GPUBuffer;
  private _skinnedVertexBuffer?: GPUBuffer;
  private _indexBuffer: GPUBuffer;
  get vertexBuffer(){
    return this._vertexBuffer;
  }
  get uvVertexBuffer(){
    return this._uvVertexBuffer;
  }
  get skinnedVertexBuffer(){
    return this._skinnedVertexBuffer;
  }
  get indexBuffer(){
    return this._indexBuffer;
  }
  constructor(primitive: MeshAsset["primitives"][0], name?: string){
    this._vertexBuffer = WebGPUHelper.createBuffer(
      primitive.attribute.interleaveArray,
      GPUBufferUsage.VERTEX | GPUBufferUsage.STORAGE,
      `${name}-interleave-vertex-buffer`
    );
    this._uvVertexBuffer = WebGPUHelper.createBuffer(
      primitive.attribute.uvArray,
      GPUBufferUsage.VERTEX,
      `${name}-uv-vertex-buffer`
    );
    if(primitive.attribute.joint.count > 0 && primitive.attribute.weight.count > 0){
      this._skinnedVertexBuffer = WebGPUHelper.createBuffer(
        primitive.attribute.skinnedInterleaveArray,
        GPUBufferUsage.STORAGE,
        `${name}-skinned-buffer`
      );
    }
    this._indexBuffer = WebGPUHelper.createBuffer(
      primitive.indices,
      GPUBufferUsage.INDEX,
      `${name}-index-buffer`
    );
  }
  public dispose(){
    this._vertexBuffer.destroy();
    this._uvVertexBuffer.destroy();
    this._indexBuffer.destroy();
  }
}