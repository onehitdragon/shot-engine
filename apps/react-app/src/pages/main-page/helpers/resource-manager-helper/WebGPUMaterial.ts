import { WebGPUHelper } from "./WebGPUHelper";
import { WebGPUSceneFrameData } from "./WebGPUSceneFrameData";

export abstract class WebGPUMaterial{
  private _id: number;
  private static _shaderModuleCache: Map<number, GPUShaderModule> = new Map();
  private static _bindGroupLayoutCache: Map<number, GPUBindGroupLayout> = new Map();
  private static _pipelineLayoutCache: Map<number, GPUPipelineLayout> = new Map();
  private _bindGroup?: GPUBindGroup;
  public get id(){ return this._id; }
  public get shaderModule(){
    let shaderModule = WebGPUMaterial._shaderModuleCache.get(this._id);
    if(!shaderModule){
      shaderModule = this.createShaderModule();
      WebGPUMaterial._shaderModuleCache.set(this._id, shaderModule);
    }
    return shaderModule;
  }
  public get bindGroupLayout(){
    let bindGroupLayout = WebGPUMaterial._bindGroupLayoutCache.get(this._id);
    if(!bindGroupLayout){
      bindGroupLayout = this.createBindGroupLayout();
      WebGPUMaterial._bindGroupLayoutCache.set(this._id, bindGroupLayout);
    }
    return bindGroupLayout;
  }
  public get pipelineLayout(){
    let pipelineLayout = WebGPUMaterial._pipelineLayoutCache.get(this._id);
    if(!pipelineLayout){
      const device = WebGPUHelper.getInstance().device;
      pipelineLayout = device.createPipelineLayout({
        bindGroupLayouts: [
          WebGPUSceneFrameData.bindGroupLayout, // group 0
          this.bindGroupLayout // group 1
        ]
      });
      WebGPUMaterial._pipelineLayoutCache.set(this._id, pipelineLayout);
    }
    return pipelineLayout;
  }
  public get bindGroup(){
    if(!this._bindGroup){
      this._bindGroup = this.createBindGroup(this.bindGroupLayout);
    }
    else if(this.needRecreateBindGroup()){
      this._bindGroup = this.createBindGroup(this.bindGroupLayout);
      console.log("recreate BindGroup");
    }
    return this._bindGroup;
  }
  constructor(id: number){
    this._id = id;
  };
  protected abstract createShaderModule(): GPUShaderModule;
  protected abstract createBindGroupLayout(): GPUBindGroupLayout;
  protected abstract needRecreateBindGroup(): boolean;
  protected abstract createBindGroup(layout: GPUBindGroupLayout): GPUBindGroup;
  public abstract dispose(): void;
}
