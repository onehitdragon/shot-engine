import { WebGPUHelper } from "./WebGPUHelper";
import { WebGPUSceneFrameData } from "./WebGPUSceneFrameData";
import shadowMapWGSL from "../shaders/shadow-map-shader/shadow-map.wgsl?raw";
import { Mat4 } from "@shot-engine/math";
import { LightInfo } from "../asset-cache/LightInfo";

export class WebGPUCSM{
  private static _instance: WebGPUCSM;
  static getInstance(){
    if(!this._instance) this._instance = new WebGPUCSM();
    return this._instance;
  }
  private _webGpuResource: {
    texture: GPUTexture,
    textureViews: GPUTextureView[], // for write
    textureArrayView: GPUTextureView, // for read
    textureSampler: GPUSampler,

    vpMatrixBuffer: GPUBuffer,
    bindGroup: GPUBindGroup,
    renderPipeline: GPURenderPipeline,
  };
  public get webGpuResource(){ return this._webGpuResource }
  private constructor(){
    const { textureSize, nCas } = LightInfo.getInstance().cascadeSetting;

    // create gpu texture
    const device = WebGPUHelper.getInstance().device;
    const texture = device.createTexture({
      label: "csm-texture",
      size: [textureSize, textureSize, nCas],
      format: "depth32float",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const textureViews: GPUTextureView[] = [];
    for(let i = 0; i < nCas; i++){
      textureViews.push(
        texture.createView({
          dimension: "2d",
          baseArrayLayer: i,
          arrayLayerCount: 1,
          aspect: "depth-only"
        })
      );
    }
    const textureArrayView = texture.createView({
      dimension: "2d-array",
      baseArrayLayer: 0,
      arrayLayerCount: nCas,
      aspect: "depth-only"
    });
    const textureSampler = device.createSampler({
      compare: "less",
      minFilter: "linear",
      magFilter: "linear",
    });

    // create gpu bind group
    const vpMatrixBuffer = WebGPUHelper.createBufferWithSize(
      nCas * WebGPUHelper.uniformAlign(),
      GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      "csm-vpMatrix-buffer"
    );
    const bindGroupLayout = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX,
          buffer: {
            hasDynamicOffset: true,
          }
        }
      ]
    });
    const bindGroup = device.createBindGroup({
      layout: bindGroupLayout,
      entries: [
        {
          binding: 0,
          resource: {
            buffer: vpMatrixBuffer,
            size: 64
          }
        }
      ],
    });
    const renderPipeline = device.createRenderPipeline({
      layout: device.createPipelineLayout({
        bindGroupLayouts: [
          WebGPUSceneFrameData.instanceGroupLayout, // group 0
          bindGroupLayout // group 1
        ]
      }),
      vertex: {
        module: device.createShaderModule({ code: shadowMapWGSL, label: "csm-shadow-map-shader" }),
        buffers: [
          {
            arrayStride: 40,
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x3" }, // position
            ]
          }
        ]
      },
      primitive: {
        topology: "triangle-list",
        cullMode: "none",
      },
      depthStencil: {
        format: "depth32float",
        depthWriteEnabled: true,
        depthCompare: "less",
      }
    });

    // set value
    this._webGpuResource = {
      texture,
      textureViews,
      textureArrayView,
      textureSampler,
      vpMatrixBuffer,
      bindGroup,
      renderPipeline
    }
  }
  public writeVPMatrices(vpMatrices: Mat4[]){
    const { vpMatrixBuffer } = this._webGpuResource;
    const device = WebGPUHelper.getInstance().device;
    for(let i = 0; i < vpMatrices.length; i++){
      device.queue.writeBuffer(
        vpMatrixBuffer, i * WebGPUHelper.uniformAlign(), vpMatrices[i].values
      );
    }
  }
}