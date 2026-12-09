import type { MeshAsset } from "@shot-engine/types";
import { WebGPUMeshBuffers } from "./WebGPUMeshBuffers";

export class WebGPUMesh{
  private _primitive: MeshAsset["primitives"][0];
  private _meshBuffers: WebGPUMeshBuffers;
  private _jointCount: number;
  public get primitive(){
    return this._primitive;
  }
  public get meshBuffers(){
    return this._meshBuffers;
  }
  public get jointCount(){
    return this._jointCount;
  }
  constructor(meshAsset: MeshAsset, primitive: MeshAsset["primitives"][0], name?: string){
    this._primitive = primitive;
    this._meshBuffers = new WebGPUMeshBuffers(primitive, name);
    this._jointCount = meshAsset.invBindPoseMatrices.length / 16;
  }
  public dispose(){
    this._meshBuffers.dispose();
  }
}
