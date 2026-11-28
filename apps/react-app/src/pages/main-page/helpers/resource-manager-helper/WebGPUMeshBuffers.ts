import type { MeshAsset } from "@shot-engine/types";
import { WebGPUHelper } from "./WebGPUHelper";

export class WebGPUMeshBuffers{
  private _vertexBuffer: GPUBuffer;
  private _indexBuffer: GPUBuffer;
  get vertexBuffer(){
    return this._vertexBuffer;
  }
  get indexBuffer(){
    return this._indexBuffer;
  }
  constructor(primitive: MeshAsset["primitives"][0], name?: string){
    this._vertexBuffer = WebGPUHelper.createBuffer(
      primitive.attribute.interleaveArray,
      GPUBufferUsage.VERTEX,
      `${name}-vertex-buffer`
    );
    this._indexBuffer = WebGPUHelper.createBuffer(
      primitive.indices,
      GPUBufferUsage.INDEX,
      `${name}-index-buffer`
    );
  }
  public dispose(){
    this._vertexBuffer.destroy();
    this._indexBuffer.destroy();
  }
}