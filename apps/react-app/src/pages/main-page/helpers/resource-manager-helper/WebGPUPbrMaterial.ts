import type { PbrMaterialAsset } from "@shot-engine/types";
import { WebGPUMaterial } from "./WebGPUMaterial";
import { MaterialToNum } from "./WebGPUSceneRenderPipeline";
import { WebGPUHelper } from "./WebGPUHelper";
import pbrWGSL from "../shaders/pbr-shader/pbr.wgsl?raw";
import type { WebGPUTexture } from "./WebGPUTexture";
import { AssetCache } from "../asset-cache/asset-cache";
import { DefaultWebGPUTexture } from "../asset-cache/default-webgputexture";

export class WebGPUPbrMaterial extends WebGPUMaterial{
  private _pbrMaterialAsset: PbrMaterialAsset;
  private _webGpuResource: {
    materialBuffer: GPUBuffer,
  };
  private _webGpuResourceRef: {
    baseMap?: WebGPUTexture,
    metallicRoughnessMap?: WebGPUTexture,
    normalMap?: WebGPUTexture,
    emissiveMap?: WebGPUTexture,
    aoMap?: WebGPUTexture,
  }
  constructor(pbrMaterialAsset: PbrMaterialAsset){
    super(MaterialToNum.pbr);
    this._pbrMaterialAsset = pbrMaterialAsset;

    // create material buffer
    const materialBuffer = this.createMaterialBuffer(pbrMaterialAsset);
    this._webGpuResource = {
      materialBuffer,
    };
    this._webGpuResourceRef = {};
  }
  private createMaterialBuffer(pbrMaterialAsset: PbrMaterialAsset){
    const {
      baseFactor, emissitveFactor, roughnessFactor, metallicFactor, normalScale, occlusionStrength,
      transparent, alphaCutoff
    } =  pbrMaterialAsset;

    const bufferView = new Uint8Array((4 + 4 + 4 + 4) * 4);
    const f32View = new Float32Array(bufferView.buffer);
    const u32View = new Uint32Array(bufferView.buffer);
    let offset = 0;
    f32View.set(baseFactor.values, offset);
    offset += 4;
    f32View.set(emissitveFactor.values, offset);
    offset += 3;
    f32View[offset] = 0.5; // reflectance
    offset += 1;
    f32View[offset] = roughnessFactor;
    offset += 1;
    f32View[offset] = metallicFactor;
    offset += 1;
    f32View[offset] = normalScale;
    offset += 1;
    f32View[offset] = occlusionStrength;
    offset += 1;
    if(transparent === "opaque") u32View[offset] = 0;
    else if(transparent === "mask") u32View[offset] = 1;
    else u32View[offset] = 2;
    offset += 1;
    f32View[offset] = alphaCutoff;
    offset += 1;

    return WebGPUHelper.createBuffer(
      bufferView,
      GPUBufferUsage.UNIFORM,
      "pbr-material-buffer"
    );
  }
  protected createShaderModule(): GPUShaderModule {
    const device = WebGPUHelper.getInstance().device;
    return device.createShaderModule({
      code: pbrWGSL,
      label: "pbr shader"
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
        },
        {
          binding: 1, // baseMap
          visibility: GPUShaderStage.FRAGMENT,
          texture: { viewDimension: "2d" }
        },
        {
          binding: 2, // baseSampler
          visibility: GPUShaderStage.FRAGMENT,
          sampler: {}
        },
        {
          binding: 3, // metallicRoughnessMap
          visibility: GPUShaderStage.FRAGMENT,
          texture: { viewDimension: "2d" }
        },
        {
          binding: 4, // metallicRoughnessSampler
          visibility: GPUShaderStage.FRAGMENT,
          sampler: {}
        },
        {
          binding: 5, // normalMap
          visibility: GPUShaderStage.FRAGMENT,
          texture: { viewDimension: "2d" }
        },
        {
          binding: 6, // normalSampler
          visibility: GPUShaderStage.FRAGMENT,
          sampler: {}
        },
        {
          binding: 7, // emissiveMap
          visibility: GPUShaderStage.FRAGMENT,
          texture: { viewDimension: "2d" }
        },
        {
          binding: 8, // emissiveSampler
          visibility: GPUShaderStage.FRAGMENT,
          sampler: {}
        },
        {
          binding: 9, // aoMap
          visibility: GPUShaderStage.FRAGMENT,
          texture: { viewDimension: "2d" }
        },
        {
          binding: 10, // aoSampler
          visibility: GPUShaderStage.FRAGMENT,
          sampler: {}
        },
      ]
    });
  }
  protected needRecreateBindGroup(): boolean {
    const assetCache = AssetCache.getInstance();
    const {
      baseTextureRef, metallicRoughnessTextureRef, emissiveTextureRef,
      normalTextureRef, occlusionTextureRef
    } = this._pbrMaterialAsset;
    let needRecreate = false;
    if(this._webGpuResourceRef.baseMap !== assetCache.getWebGpuTexture(baseTextureRef)){
      needRecreate = true;
    }
    if(this._webGpuResourceRef.metallicRoughnessMap !== assetCache.getWebGpuTexture(metallicRoughnessTextureRef)){
      needRecreate = true;
    }
    if(this._webGpuResourceRef.normalMap !== assetCache.getWebGpuTexture(normalTextureRef)){
      needRecreate = true;
    }
    if(this._webGpuResourceRef.emissiveMap !== assetCache.getWebGpuTexture(emissiveTextureRef)){
      needRecreate = true;
    }
    if(this._webGpuResourceRef.aoMap !== assetCache.getWebGpuTexture(occlusionTextureRef)){
      needRecreate = true;
    }
    return needRecreate;
  }
  protected createBindGroup(layout: GPUBindGroupLayout): GPUBindGroup {
    const assetCache = AssetCache.getInstance();
    const {
      baseTextureRef, metallicRoughnessTextureRef, emissiveTextureRef,
      normalTextureRef, occlusionTextureRef
    } = this._pbrMaterialAsset;
    this._webGpuResourceRef.baseMap = assetCache.getWebGpuTexture(baseTextureRef);
    this._webGpuResourceRef.metallicRoughnessMap = assetCache.getWebGpuTexture(metallicRoughnessTextureRef);
    this._webGpuResourceRef.normalMap = assetCache.getWebGpuTexture(normalTextureRef);
    this._webGpuResourceRef.emissiveMap = assetCache.getWebGpuTexture(emissiveTextureRef);
    this._webGpuResourceRef.aoMap = assetCache.getWebGpuTexture(occlusionTextureRef);

    const device = WebGPUHelper.getInstance().device;
    const { defaultWhite, defaultNormal } = DefaultWebGPUTexture.getInstance();
    const { baseMap, metallicRoughnessMap, normalMap, emissiveMap, aoMap } = this._webGpuResourceRef;
    const getWebGpuTexture = (refTexture: WebGPUTexture | undefined, defaultTexture: WebGPUTexture) => {
      if(refTexture) return refTexture;
      return defaultTexture;
    }
    
    return device.createBindGroup({
      layout,
      entries: [
        {
          binding: 0,
          resource: {
            buffer: this._webGpuResource.materialBuffer
          }
        },
        {
          binding: 1, // baseMap
          resource: getWebGpuTexture(baseMap, defaultWhite).view
        },
        {
          binding: 2, // baseSampler
          resource: getWebGpuTexture(baseMap, defaultWhite).sampler
        },
        {
          binding: 3, // metallicRoughnessMap
          resource: getWebGpuTexture(metallicRoughnessMap, defaultWhite).view
        },
        {
          binding: 4, // metallicRoughnessSampler
          resource: getWebGpuTexture(metallicRoughnessMap, defaultWhite).sampler
        },
        {
          binding: 5, // normalMap
          resource: getWebGpuTexture(normalMap, defaultNormal).view
        },
        {
          binding: 6, // normalMapSampler
          resource: getWebGpuTexture(normalMap, defaultNormal).sampler
        },
        {
          binding: 7, // emissiveMap
          resource: getWebGpuTexture(emissiveMap, defaultWhite).view
        },
        {
          binding: 8, // emissiveMapSampler
          resource: getWebGpuTexture(emissiveMap, defaultWhite).sampler
        },
        {
          binding: 9, // aoMap
          resource: getWebGpuTexture(aoMap, defaultWhite).view
        },
        {
          binding: 10, // aoMapSampler
          resource: getWebGpuTexture(aoMap, defaultWhite).sampler
        },
      ]
    });
  }
  public dispose(): void{
    this._webGpuResource.materialBuffer.destroy();
  }

}
