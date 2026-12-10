import { KTXTranscoder } from "@shot-engine/ktx-tool/transcoder";
import type { AssetProperty, ImageAsset } from "@shot-engine/types";
import { WebGPUHelper } from "./WebGPUHelper";

export class WebGPUTexture{
  private _webGpuResource: {
    texture: GPUTexture,
    textureView: GPUTextureView,
    textureSampler: GPUSampler,
  }
  public get view(){ return this._webGpuResource.textureView; }
  public get sampler(){ return this._webGpuResource.textureSampler; }
  private constructor(texture: GPUTexture, textureView: GPUTextureView, textureSampler: GPUSampler){
    this._webGpuResource = {
      texture, textureView, textureSampler
    };
  }
  public static async Create(imageAsset: ImageAsset, property: AssetProperty.Image, name?: string){
    const { ktx2 } = imageAsset;
    
    // transcode
    const { webgpuFormat, stringFormat } = WebGPUTexture.compressedTextureFormat(imageAsset, property);
    const transcodeInfos = await KTXTranscoder.transcodeAsync({ ktx2, type: stringFormat });
    const { origWidth, origHeight } = transcodeInfos[0].info;
    const mipLevelCount = transcodeInfos.length;

    // create texture
    const device = WebGPUHelper.getInstance().device;
    const texture = device.createTexture({
      label: `${name}-texture`,
      size: [origWidth, origHeight],
      dimension: "2d",
      mipLevelCount,
      format: webgpuFormat,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    const textureView = texture.createView({
      label: `${name}-texture-view`,
      dimension: "2d",
      mipLevelCount,
    });
    const textureSampler = WebGPUTexture.createSampler(property);

    // write texture
    const blockByte = stringFormat === "bc1" ? 8 : 16;
    for(let mipIdx = 0; mipIdx < mipLevelCount; mipIdx++){
      const { info, compressed } = transcodeInfos[mipIdx];
      const { numBlocksX, numBlocksY } = info;
      device.queue.writeTexture(
        {
          texture,
          mipLevel: mipIdx,
        },
        compressed,
        {
          bytesPerRow: numBlocksX * blockByte,
          rowsPerImage: numBlocksY,
        },
        {
          width: numBlocksX * 4,
          height: numBlocksY * 4,
        }
      );
    }

    //
    return new WebGPUTexture(texture, textureView, textureSampler);
  }
  public static CreateWithColor(colorData: Uint8Array){
    // create texture
    const device = WebGPUHelper.getInstance().device;
    const texture = device.createTexture({
      label: `${colorData.toString()}-color-texture`,
      size: [1, 1],
      dimension: "2d",
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    const textureView = texture.createView({
      label: `${colorData.toString()}-color-texture-view`,
      dimension: "2d",
    });
    const textureSampler = device.createSampler({});

    // write
    device.queue.writeTexture(
      {
        texture,
      },
      colorData,
      {
        bytesPerRow: 4,
        rowsPerImage: 1,
      },
      {
        width: 1,
        height: 1,
      }
    );

    //
    return new WebGPUTexture(texture, textureView, textureSampler);
  }
  public static compressedTextureFormat(imageAsset: ImageAsset, property: AssetProperty.Image){    
    // find format
    const { hasAlpha } = imageAsset;
    const result: {
      webgpuFormat: GPUTextureFormat,
      stringFormat: "bc1" | "bc3" | "bc5"
    } = {
      webgpuFormat: "bc1-rgba-unorm-srgb",
      stringFormat: "bc1"
    };
    if(property.imageType === "Texture"){
      const { sRGB } = property;
      if(!hasAlpha){
        if(!sRGB) result.webgpuFormat = "bc1-rgba-unorm";
        else result.webgpuFormat = "bc1-rgba-unorm-srgb";
        result.stringFormat = "bc1";
      }
      else{
        if(!sRGB) result.webgpuFormat = "bc3-rgba-unorm";
        else result.webgpuFormat = "bc3-rgba-unorm-srgb";
        result.stringFormat = "bc3";
      }
    }
    if(property.imageType === "NormalMap"){
      result.webgpuFormat = "bc5-rg-unorm";
      result.stringFormat = "bc5";
    }
    return result;
  }
  public static createSampler(property: AssetProperty.Image){
    const { filterMode, wrapModeS, wrapModeT } = property;
    const device = WebGPUHelper.getInstance().device;
    const samplerDes: GPUSamplerDescriptor = {};

    if(filterMode === "NONE"){
      samplerDes.minFilter = "nearest";
      samplerDes.magFilter = "nearest";
      samplerDes.mipmapFilter = "nearest";
    }
    else if(filterMode === "LINEAR"){
      samplerDes.minFilter = "linear";
      samplerDes.magFilter = "linear";
      samplerDes.mipmapFilter = "linear";
    }

    if(wrapModeS === "REPEAT"){
      samplerDes.addressModeU = "repeat";
    }
    else if(wrapModeS === "CLAMP"){
      samplerDes.addressModeU = "clamp-to-edge";
    }
    else if(wrapModeS === "MIRROR"){
      samplerDes.addressModeU = "mirror-repeat";
    }

    if(wrapModeT === "REPEAT"){
      samplerDes.addressModeV = "repeat";
    }
    else if(wrapModeT === "CLAMP"){
      samplerDes.addressModeV = "clamp-to-edge";
    }
    else if(wrapModeT === "MIRROR"){
      samplerDes.addressModeV = "mirror-repeat";
    }

    return device.createSampler(samplerDes);
  }
  public dispose(){
    this._webGpuResource.texture.destroy();
  }
}
