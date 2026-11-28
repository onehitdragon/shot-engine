import type { MeshAsset } from "@shot-engine/types";
import { WebGPUMeshBuffers } from "./WebGPUMeshBuffers";

export class WebGPUMesh{
  private _meshBuffers: WebGPUMeshBuffers;
  get meshBuffers(){
    return this._meshBuffers;
  }
  constructor(primitive: MeshAsset["primitives"][0], name?: string){
    this._meshBuffers = new WebGPUMeshBuffers(primitive, name);
  }
  public dispose(){
    this._meshBuffers.dispose();
  }
}
