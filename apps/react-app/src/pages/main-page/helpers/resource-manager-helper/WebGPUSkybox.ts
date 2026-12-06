import { getCubeMeshData } from "../scene-manager-helper/mesh-datas";
import { WebGPUHelper } from "./WebGPUHelper";
import skyboxWGSL from "../shaders/skybox-shader/skybox.wgsl?raw";
import { WebGPUSceneFrameData } from "./WebGPUSceneFrameData";
import { WebGPURenderer } from "./WebGPURenderer";

export class WebGPUSkybox{
  private static _instance: WebGPUSkybox;
  static getInstance(){
    if(!this._instance) this._instance = new WebGPUSkybox();
    return this._instance;
  }
  private _webGpuResource: {
    vertexBuffer: GPUBuffer,
    indexBuffer: GPUBuffer,
    indexCount: number,
    indexType: GPUIndexFormat,
    renderPipeline: GPURenderPipeline,
  }
  private static _bindGroupLayout?: GPUBindGroupLayout;
  public get webGpuResource(){ return this._webGpuResource }
  public static get bindGroupLayout(){
    if(!WebGPUSkybox._bindGroupLayout){
      WebGPUSkybox._bindGroupLayout = WebGPUSkybox.createBindGroupLayout();
    }
    return WebGPUSkybox._bindGroupLayout;
  }
  private constructor(){
    const { vertices, vertexIndices } = getCubeMeshData();
    const vertexBuffer = WebGPUHelper.createBuffer(vertices, GPUBufferUsage.VERTEX, "skybox-cube-vertex-buffer");
    const indexBuffer = WebGPUHelper.createBuffer(vertexIndices, GPUBufferUsage.INDEX, "skybox-cube-index-buffer");
    const device = WebGPUHelper.getInstance().device;
    const { presentationFormat, depthFormat, sampleCount } =  WebGPURenderer.getInstance().canvasInfo;
    const renderPipeline = device.createRenderPipeline({
      layout: device.createPipelineLayout({
        bindGroupLayouts: [
          WebGPUSceneFrameData.cameraGroupLayout,
          WebGPUSkybox.bindGroupLayout,
        ]
      }),
      vertex: {
        module: device.createShaderModule({ code: skyboxWGSL, label: "sky-box-vertex-shader" }),
        buffers: [
          {
            arrayStride: 12,
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x3" }, // position
            ]
          }
        ]
      },
      fragment: {
        module: device.createShaderModule({ code: skyboxWGSL, label: "sky-box-frag-shader" }),
        targets: [
          {
            format: presentationFormat
          }
        ],
      },
      primitive: {
        topology: "triangle-list",
        cullMode: "none",
      },
      depthStencil: {
        format: depthFormat,
        depthWriteEnabled: true,
        depthCompare: "less-equal",
      },
      multisample: {
        count: sampleCount
      }
    });
    this._webGpuResource = {
      vertexBuffer,
      indexBuffer,
      indexCount: vertexIndices.length,
      indexType: "uint16",
      renderPipeline,
    }
  }
  private static createBindGroupLayout(){
    const device = WebGPUHelper.getInstance().device;
    return device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.FRAGMENT,
          texture: {
            viewDimension: "cube"
          }
        },
        {
          binding: 1,
          visibility: GPUShaderStage.FRAGMENT,
          sampler: {}
        }
      ]
    });
  }
}