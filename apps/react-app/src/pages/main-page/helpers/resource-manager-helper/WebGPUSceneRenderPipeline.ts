import type { RenderBatchData } from "../../components/scene-tab/SceneRenderer";
import { WebGPUHelper } from "./WebGPUHelper";
import { WebGPURenderer } from "./WebGPURenderer";

export const MaterialToNum = {
  simple: 0,
  // pbr: 1,
}
const TransparentToNum = {
  opaque: 0,
  mask: 0,
  blend: 1,
}
const CullingToNum = {
  none: 0,
  back: 1,
  front: 2
}
export class WebGPUSceneRenderPipeline{
  private _renderPipelineCache: Map<number, GPURenderPipeline>;
  constructor(){
    this._renderPipelineCache = new Map();
  }
  private vertexBufferLayouts(): GPUVertexBufferLayout[]{
    return [
      {
        arrayStride: 40,
        attributes: [
          { shaderLocation: 0, offset: 0, format: "float32x3" }, // position
          { shaderLocation: 1, offset: 12, format: "float32x3" }, // normal
          { shaderLocation: 2, offset: 24, format: "float32x4" }, // tangent
        ]
      },
      {
        arrayStride: 8,
        attributes: [
          { shaderLocation: 3, offset: 0, format: "float32x2" }, // uv
        ]
      }
    ];
  }
  private blendState(): GPUBlendState{
    return {
      color: {
        operation: "add",
        srcFactor: "src-alpha",
        dstFactor: "one-minus-src-alpha"
      },
      alpha: {
        operation: "add",
        srcFactor: "src-alpha",
        dstFactor: "one-minus-src-alpha"
      }
    };
  }
  public getRenderPipeline(batch: RenderBatchData){
    const { materialAsset, gpuResource } = batch;
    const { transparent, culling } = materialAsset;
    const materialNum = gpuResource.webGpuMaterial.id; // 12 bit
    const transparentNum = TransparentToNum[transparent]; // 2 bit
    const cullingNum = CullingToNum[culling]; // 2 bit
    const key = (materialNum << 20) | (transparentNum << 18) | (cullingNum << 16);

    // check existed
    let renderPipeline = this._renderPipelineCache.get(key);
    if(renderPipeline) return renderPipeline;

    // create new render pipeline
    const { pipelineLayout, shaderModule } = gpuResource.webGpuMaterial;
    const device = WebGPUHelper.getInstance().device;
    const { presentationFormat, depthFormat, sampleCount } =  WebGPURenderer.getInstance().canvasInfo;
    renderPipeline = device.createRenderPipeline({
      layout: pipelineLayout,
      vertex: {
        module: shaderModule,
        buffers: this.vertexBufferLayouts()
      },
      fragment: {
        module: shaderModule,
        targets: [
          {
            format: presentationFormat,
            blend: transparent === "blend" ? this.blendState() : undefined,
          }
        ],
      },
      primitive: {
        topology: "triangle-list",
        cullMode: culling
      },
      depthStencil: {
        format: depthFormat,
        depthWriteEnabled: true,
        depthCompare: "less",
      } as GPUDepthStencilState,
      multisample: {
        count: sampleCount
      }
    });

    // return
    this._renderPipelineCache.set(key, renderPipeline);
    return renderPipeline;
  }
  public getRenderPipelineCount(){
    return this._renderPipelineCache.size;
  }
}