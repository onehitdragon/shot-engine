import { LightInfo } from "../asset-cache/LightInfo";
import { WebGPUHelper } from "./WebGPUHelper";
import { WebGPUSceneFrameData } from "./WebGPUSceneFrameData";
import shadowMapWGSL from "../shaders/shadow-map-shader/shadow-map.wgsl?raw";
import { Mat4 } from "@shot-engine/math";

export class WebGPUSpotLight{
  private static _instance: WebGPUSpotLight;
  static getInstance(){
    if(!this._instance) this._instance = new WebGPUSpotLight();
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
  }
  public get webGpuResource(){ return this._webGpuResource }
  private constructor(){
    const { textureSize, maxSpotCount } = LightInfo.getInstance().spotSetting;
    
    // create gpu texture
    const device = WebGPUHelper.getInstance().device;
    const texture = device.createTexture({
      label: "spot-light-texture",
      size: [textureSize, textureSize, maxSpotCount],
      format: "depth32float",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const textureViews: GPUTextureView[] = [];
    for(let i = 0; i < maxSpotCount; i++){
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
      arrayLayerCount: maxSpotCount,
      aspect: "depth-only"
    });
    const textureSampler = device.createSampler({
      compare: "less",
      minFilter: "linear",
      magFilter: "linear",
    });

    // create gpu bind group
    const vpMatrixBuffer = WebGPUHelper.createBufferWithSize(
      maxSpotCount * WebGPUHelper.uniformAlign(),
      GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      "spot-vpMatrix-buffer"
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
        module: device.createShaderModule({ code: shadowMapWGSL, label: "spot-shadow-map-shader" }),
        buffers: [
          {
            arrayStride: 48,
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