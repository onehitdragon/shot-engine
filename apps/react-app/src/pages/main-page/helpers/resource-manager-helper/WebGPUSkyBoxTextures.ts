import { KTXTranscoder } from "@shot-engine/ktx-tool/transcoder";
import type { HdrAsset } from "@shot-engine/types";
import { WebGPUHelper } from "./WebGPUHelper";
import { WebGPUSkybox } from "./WebGPUSkybox";

export class WebGPUSkyBoxTextures{
  private _webGpuResource: {
    envMapTexture: GPUTexture,
    envMapView: GPUTextureView,
    envSampler: GPUSampler,
    skyBoxBindGroup: GPUBindGroup
  }
  public get webGpuResource(){ return this._webGpuResource; }
  private constructor(
    envMapTexture: GPUTexture,
    envMapView: GPUTextureView,
    envSampler: GPUSampler,
    skyBoxBindGroup: GPUBindGroup
  ){
    this._webGpuResource = {
      envMapTexture,
      envMapView,
      envSampler,
      skyBoxBindGroup
    }
  }
  public static async Create(hdrAsset: HdrAsset){
    const { enviromentMapKtx2 } = hdrAsset;

    // transcode
    const faces = await KTXTranscoder.transcodeCubeAsync({ ktx2: enviromentMapKtx2, type: "bc6h" });
    const { origWidth, origHeight } = faces[0][0].info;
    const mipLevelCount = faces[0].length;

    // create env texture
    const device = WebGPUHelper.getInstance().device;
    const envMapTexture = device.createTexture({
      label: "env-map-texture",
      size: [origWidth, origHeight, 6],
      dimension: "2d",
      mipLevelCount,
      format: "bc6h-rgb-ufloat",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    const envMapView = envMapTexture.createView({
      label: "env-map-texture-view",
      dimension: "cube",
      mipLevelCount,
      baseArrayLayer: 0,
      arrayLayerCount: 6,
    });
    const envSampler = device.createSampler({
      magFilter: "linear",
      minFilter: "linear",
      mipmapFilter: "linear",
    });

    // create bind group
    const skyBoxBindGroup = device.createBindGroup({
      layout: WebGPUSkybox.bindGroupLayout,
      entries: [
        {
          binding: 0,
          resource: envMapView
        },
        {
          binding: 1,
          resource: envSampler
        }
      ]
    });

    // write env texture
    const zFace = [4, 0, 5, 1, 2, 3];
    for(let faceIdx = 0; faceIdx < 6; faceIdx++){
      for(let mipIdx = 0; mipIdx < mipLevelCount; mipIdx++){
        const { info, compressed } = faces[faceIdx][mipIdx];
        const { numBlocksX, numBlocksY } = info;
        device.queue.writeTexture(
          {
            texture: envMapTexture,
            mipLevel: mipIdx,
            origin: { x: 0, y: 0, z: zFace[faceIdx] }
          },
          compressed,
          {
            bytesPerRow: numBlocksX * 16,
            rowsPerImage: numBlocksY,
          },
          {
            width: numBlocksX * 4,
            height: numBlocksY * 4,
            depthOrArrayLayers: 1
          }
        );
      }
    }

    //
    const instance = new WebGPUSkyBoxTextures(
      envMapTexture, envMapView, envSampler, skyBoxBindGroup
    );
    return instance;
  }
  public dispose(){
    this._webGpuResource.envMapTexture.destroy();
  }
}