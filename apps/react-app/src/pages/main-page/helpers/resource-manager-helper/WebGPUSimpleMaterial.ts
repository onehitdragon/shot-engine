import { WebGPUHelper } from "./WebGPUHelper";
import { type SimpleMaterialAsset } from "@shot-engine/types";
import { WebGPUMaterial } from "./WebGPUMaterial";
import simpleWGSL from "../shaders/simple-shader/simple.wgsl?raw";
import { MaterialToNum } from "./WebGPUSceneRenderPipeline";

export class WebGPUSimpleMaterial extends WebGPUMaterial{
  private _webGpuResource: {
    materialBuffer: GPUBuffer
  };
  constructor(simpleMaterialAsset: SimpleMaterialAsset){
    super(MaterialToNum.simple);
    const { color, transparent, alphaCutoff } =  simpleMaterialAsset;

    // create material buffer
    const bufferView = new Uint8Array(32);
    const f32View = new Float32Array(bufferView.buffer);
    const u32View = new Uint32Array(bufferView.buffer);
    f32View.set(color.values, 0);
    if(transparent === "opaque") u32View[4] = 0;
    else if(transparent === "mask") u32View[4] = 1;
    else u32View[4] = 2;
    f32View[5] = alphaCutoff;
    this._webGpuResource = {
      materialBuffer: WebGPUHelper.createBuffer(bufferView, GPUBufferUsage.UNIFORM, "simple-material-buffer")
    }
  }
  protected createShaderModule(): GPUShaderModule {
    const device = WebGPUHelper.getInstance().device;
    return device.createShaderModule({
      code: simpleWGSL,
      label: "simple shader"
    });
  }
  protected createBindGroupLayout(): GPUBindGroupLayout {
    const device = WebGPUHelper.getInstance().device;
    return device.createBindGroupLayout({
      entries: [
        {
          binding: 0, // material
          visibility: GPUShaderStage.FRAGMENT,
          buffer: {}
        }
      ]
    });
  }
  protected needRecreateBindGroup(): boolean {
    return false;
  }
  protected createBindGroup(layout: GPUBindGroupLayout): GPUBindGroup {
    const device = WebGPUHelper.getInstance().device;
    return device.createBindGroup({
      layout,
      entries: [
        {
          binding: 0,
          resource: {
            buffer: this._webGpuResource.materialBuffer
          }
        }
      ]
    });
  }
  public dispose(): void{
    this._webGpuResource.materialBuffer.destroy();
  }
}