import { WebGPUHelper } from "./WebGPUHelper";
import { getSceneCanvas } from "./CanvasHelper";
import { WebGPUSceneFrameData } from "./WebGPUSceneFrameData";
import { WebGPUSceneRenderPipeline } from "./WebGPUSceneRenderPipeline";
import type { RenderCameraData, RenderInstanceData, RenderPassData } from "../../components/scene-tab/SceneRenderer";

export class WebGPURenderer{
  private static _instance: WebGPURenderer;
  static getInstance(){
    if(!this._instance) this._instance = new WebGPURenderer();
    return this._instance;
  }
  private _canvasInfo: {
    canvas: HTMLCanvasElement,
    canvasContext: GPUCanvasContext,
    presentationFormat: GPUTextureFormat,
    depthFormat: GPUTextureFormat,
    sampleCount: number,
    msaaTexture?: GPUTexture,
    msaaTextureView?: GPUTextureView,
    depthTexture?: GPUTexture,
    depthTextureView?: GPUTextureView
  }
  private _sceneFrameData: WebGPUSceneFrameData;
  private _sceneRenderPipeline: WebGPUSceneRenderPipeline;
  get canvasInfo(){
    return this._canvasInfo;
  }
  private constructor(){
    const device = WebGPUHelper.getInstance().device;

    // setup canvas info
    const canvas = getSceneCanvas();
    const context = canvas.getContext("webgpu");
    if(!context) throw "canvas dont support webgpu context";
    const presentationFormat = navigator.gpu.getPreferredCanvasFormat();
    context.configure({
      device,
      format: presentationFormat,
      alphaMode: "opaque",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    this._canvasInfo = {
      canvas,
      canvasContext: context,
      presentationFormat,
      depthFormat: "depth24plus",
      sampleCount: 4 // 1 or 4
    }

    // init frame data
    this._sceneFrameData = new WebGPUSceneFrameData("frame");
    this._sceneRenderPipeline = new WebGPUSceneRenderPipeline();
  }
  public onCanvasResize(){
    // this function be called first time when call observer.observe(canvas); in SceneWindow.ts
    const device = WebGPUHelper.getInstance().device;
    const { canvas, msaaTexture, depthTexture } = this.canvasInfo;
    const { presentationFormat, depthFormat, sampleCount } = this.canvasInfo;

    // check need resize
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(
      1, Math.min(device.limits.maxTextureDimension2D, Math.round(canvas.clientWidth * dpr))
    );
    const height = Math.max(
      1, Math.min(device.limits.maxTextureDimension2D, Math.round(canvas.clientHeight * dpr))
    );
    const needResize = !depthTexture || (width !== canvas.width) || (height !== canvas.height);
    if(!needResize) return;

    // destroy old textures
    if(msaaTexture) msaaTexture.destroy();
    if(depthTexture) depthTexture.destroy();

    // create new textures
    canvas.width = width;
    canvas.height = height;
    if(sampleCount > 1){
      const newMsaaTexture = device.createTexture({
        format: presentationFormat,
        size: [canvas.width, canvas.height],
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
        sampleCount
      });
      this.canvasInfo.msaaTexture = newMsaaTexture;
      this.canvasInfo.msaaTextureView = newMsaaTexture.createView();
    }
    else{
      this.canvasInfo.msaaTexture = undefined;
      this.canvasInfo.msaaTextureView = undefined;
    }
    const newDepthTexture = device.createTexture({
      format: depthFormat,
      size: [canvas.width, canvas.height],
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
      sampleCount
    });
    this.canvasInfo.depthTexture = newDepthTexture;
    this.canvasInfo.depthTextureView = newDepthTexture.createView();
  }
  private getCanvasTextures(){
    const { sampleCount, depthTextureView, msaaTextureView, canvasContext } = this._canvasInfo;
    if(!depthTextureView) throw "depthTextureView is not created";
    if(sampleCount > 1){
      if(!msaaTextureView) throw "sampleCount > 1 but renderTargetView is not created";
    }
    return [
      canvasContext.getCurrentTexture().createView(),
      msaaTextureView,
      depthTextureView
    ] as const;
  }
  public startRender(){
    const device = WebGPUHelper.getInstance().device;
    const commandEncoder = device.createCommandEncoder({ label: `scene-render-command` });
    const endRender = () => {
      device.queue.submit([commandEncoder.finish()]);
    }
    return {
      commandEncoder,
      endRender,
    };
  }
  public writeCamera(renderCameraData: RenderCameraData){
    const { vpMat4, positon } = renderCameraData;
    this._sceneFrameData.writeCamera(vpMat4, positon);
  }
  public writeIntances(renderInstanceDatas: RenderInstanceData[]){
    this._sceneFrameData.writeInstance(renderInstanceDatas);
  }
  public opaqueTransPass(
    opaqueRenderPassData: RenderPassData,
    transRenderPassData: RenderPassData,
    commandEncoder: GPUCommandEncoder
  ){
    // create render pass
    const [canvasTextureView, msaaTextureView, depthTextureView] = this.getCanvasTextures();
    const renderPass = commandEncoder.beginRenderPass({
      label: `scene-render-pass`,
      colorAttachments: [{
        view: msaaTextureView || canvasTextureView,
        resolveTarget: msaaTextureView ? canvasTextureView : undefined,
        loadOp: "clear",
        storeOp: msaaTextureView ? "discard" : "store",
        clearValue: { r: 0.5, g: 0.5, b: 0.5, a: 1 },
      }],
      depthStencilAttachment: {
        view: depthTextureView,
        depthLoadOp: "clear",
        depthStoreOp: "discard",
        depthClearValue: 1
      }
    });

    // bind scene frame data
    renderPass.setBindGroup(0, this._sceneFrameData.bindGroup);

    // batch loop
    let firstInstance = 0;
    const batchLooper = (renderPassData: RenderPassData) => {
      const { batchs } = renderPassData;
      for(const batch of batchs){
        const { gpuResource, primitive, renderNodeDatas } = batch;
        const { webGpuMesh, webGpuMaterial } = gpuResource;
        const renderPipeline = this._sceneRenderPipeline.getRenderPipeline(batch);
        renderPass.setPipeline(renderPipeline);
        renderPass.setBindGroup(1, webGpuMaterial.bindGroup);
        renderPass.setVertexBuffer(0, webGpuMesh.meshBuffers.vertexBuffer);
        renderPass.setIndexBuffer(webGpuMesh.meshBuffers.indexBuffer, primitive.indexType);
        renderPass.drawIndexed(primitive.indexCount, renderNodeDatas.length, 0, 0, firstInstance);
        firstInstance += renderNodeDatas.length;
      }
    }
    batchLooper(opaqueRenderPassData);
    batchLooper(transRenderPassData);

    // end render pass
    renderPass.end();
  }
  public getReport(){
    const renderPipelineCount = this._sceneRenderPipeline.getRenderPipelineCount();
    return {
      renderPipelineCount
    }
  }
  
}
