import { WebGPUHelper } from "./WebGPUHelper";
import { getSceneCanvas } from "./CanvasHelper";
import { WebGPUSceneFrameData } from "./WebGPUSceneFrameData";
import { WebGPUSceneRenderPipeline } from "./WebGPUSceneRenderPipeline";
import type { RenderCameraData, RenderInstanceData, RenderPassData } from "../../components/scene-tab/SceneRenderer";
import { LightInfo } from "../asset-cache/LightInfo";
import { WebGPUCSM } from "./WebGPUCSM";
import { WebGPUSpotLight } from "./WebGPUSpotLight";
import { SkyBoxInfo } from "../asset-cache/SkyBoxInfo";
import { WebGPUSkybox } from "./WebGPUSkybox";
import { AssetCache } from "../asset-cache/asset-cache";
import { WebGPUSkinnedMesh } from "./WebGPUSkinnedMesh";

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
      depthFormat: "depth32float",
      sampleCount: 1 // 1 or 4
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
    const { vpMat4, projMat4, viewMat4, positon } = renderCameraData;
    this._sceneFrameData.writeCamera(vpMat4, projMat4, viewMat4, positon);
  }
  public writeIntances(renderInstanceDatas: RenderInstanceData[]){
    this._sceneFrameData.writeInstance(renderInstanceDatas);
  }
  public writeLight(){
    this._sceneFrameData.writeLight();
  }
  public skinnedPass(
    opaqueRenderPassData: RenderPassData,
    transRenderPassData: RenderPassData,
    commandEncoder: GPUCommandEncoder
  ){
    const computePass = commandEncoder.beginComputePass({
      label: "skinned-compute-pass"
    });
    computePass.setPipeline(WebGPUSkinnedMesh.computePipeline);

    // helpers
    const batchLooper = (renderPassData: RenderPassData) => {
      const { batchs } = renderPassData;
      const vertexCountArray = new Uint32Array(1);
      for(const batch of batchs){
        const { renderNodeDatas } = batch;
        for(const renderNodeData of renderNodeDatas){
          const { skinned, primitive } = renderNodeData;
          if(!skinned) continue;
          const { skinMatrices, webGpuSkinnedMesh } = skinned;
          const vertexCount = primitive.attribute.position.count;
          vertexCountArray[0] = vertexCount;
          webGpuSkinnedMesh.writeSkinMatrices(skinMatrices);
          computePass.setBindGroup(0, webGpuSkinnedMesh.bindGroup);
          computePass.setImmediates(0, vertexCountArray);
          computePass.dispatchWorkgroups(Math.ceil(vertexCount / 64));
        }
      }
    }
    batchLooper(opaqueRenderPassData);
    batchLooper(transRenderPassData);

    computePass.end();
  }
  public csmShadowPass(
    opaqueRenderPassData: RenderPassData,
    commandEncoder: GPUCommandEncoder
  ){
    const { directionalLight } = LightInfo.getInstance();
    if(!directionalLight || !directionalLight.light.shadow.enable) return;

    const { cascadeSetting, cascadeFrameData } = LightInfo.getInstance();
    const { nCas } = cascadeSetting;
    const { cascadeVPs } = cascadeFrameData;
    const gpuCSM = WebGPUCSM.getInstance();
    const { textureViews, bindGroup, renderPipeline } = gpuCSM.webGpuResource;
    gpuCSM.writeVPMatrices(cascadeVPs);

    for(let i = 0; i < nCas; i++){
      // create render pass
      const renderPass = commandEncoder.beginRenderPass({
        label: `csm-shadow-render-pass-${i}`,
        colorAttachments: [],
        depthStencilAttachment: {
          view: textureViews[i],
          depthLoadOp: "clear",
          depthStoreOp: "store",
          depthClearValue: 1
        }
      });
      renderPass.setPipeline(renderPipeline);
      renderPass.setBindGroup(0, this._sceneFrameData.instanceBindGroup);
      renderPass.setBindGroup(1, bindGroup, [i * WebGPUHelper.uniformAlign()]);

      // batch loop
      const { batchs } = opaqueRenderPassData;
      let firstInstance = 0;
      for(const batch of batchs){
        const { gpuResource, primitive, renderNodeDatas, skinned } = batch;
        const { webGpuMesh } = gpuResource;
        if(!skinned) renderPass.setVertexBuffer(0, webGpuMesh.meshBuffers.vertexBuffer);
        else{
          const { webGpuSkinnedMesh } = skinned;
          renderPass.setVertexBuffer(0, webGpuSkinnedMesh.vertexOutBuffer);
        }
        renderPass.setIndexBuffer(webGpuMesh.meshBuffers.indexBuffer, primitive.indexType);
        renderPass.drawIndexed(primitive.indexCount, renderNodeDatas.length, 0, 0, firstInstance);
        firstInstance += renderNodeDatas.length;
      }

      // end render pass
      renderPass.end();
    }
  }
  public spotShadowPass(
    opaqueRenderPassData: RenderPassData,
    commandEncoder: GPUCommandEncoder
  ){
    const { spotLights, spotFrameData } = LightInfo.getInstance();
    const { spotVPs } = spotFrameData;
    const gpuSpotLight = WebGPUSpotLight.getInstance();
    const { textureViews, renderPipeline, bindGroup } = gpuSpotLight.webGpuResource;
    gpuSpotLight.writeVPMatrices(spotVPs);

    for(let i = 0; i < spotLights.length; i++){
      // create render pass
      const renderPass = commandEncoder.beginRenderPass({
        label: `spot-shadow-render-pass-${i}`,
        colorAttachments: [],
        depthStencilAttachment: {
          view: textureViews[i],
          depthLoadOp: "clear",
          depthStoreOp: "store",
          depthClearValue: 1
        }
      });
      renderPass.setPipeline(renderPipeline);
      renderPass.setBindGroup(0, this._sceneFrameData.instanceBindGroup);
      renderPass.setBindGroup(1, bindGroup, [i * WebGPUHelper.uniformAlign()]);

      // batch loop
      const { batchs } = opaqueRenderPassData;
      let firstInstance = 0;
      for(const batch of batchs){
        const { gpuResource, primitive, renderNodeDatas, skinned } = batch;
        const { webGpuMesh } = gpuResource;
        if(!skinned) renderPass.setVertexBuffer(0, webGpuMesh.meshBuffers.vertexBuffer);
        else{
          const { webGpuSkinnedMesh } = skinned;
          renderPass.setVertexBuffer(0, webGpuSkinnedMesh.vertexOutBuffer);
        }
        renderPass.setIndexBuffer(webGpuMesh.meshBuffers.indexBuffer, primitive.indexType);
        renderPass.drawIndexed(primitive.indexCount, renderNodeDatas.length, 0, 0, firstInstance);
        firstInstance += renderNodeDatas.length;
      }

      // end render pass
      renderPass.end();
    }
  }
  public scenePass(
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

    // render opaque & transparent object
    let firstInstance = 0;
    const batchLooper = (renderPassData: RenderPassData) => {
      const { batchs } = renderPassData;
      for(const batch of batchs){
        const { gpuResource, primitive, renderNodeDatas, skinned } = batch;
        const { webGpuMesh, webGpuMaterial } = gpuResource;
        const renderPipeline = this._sceneRenderPipeline.getRenderPipeline(batch);
        renderPass.setPipeline(renderPipeline);
        renderPass.setBindGroup(1, webGpuMaterial.bindGroup);
        if(!skinned) renderPass.setVertexBuffer(0, webGpuMesh.meshBuffers.vertexBuffer);
        else{
          const { webGpuSkinnedMesh } = skinned;
          renderPass.setVertexBuffer(0, webGpuSkinnedMesh.vertexOutBuffer);
        }
        renderPass.setVertexBuffer(1, webGpuMesh.meshBuffers.uvVertexBuffer);
        renderPass.setIndexBuffer(webGpuMesh.meshBuffers.indexBuffer, primitive.indexType);
        renderPass.drawIndexed(primitive.indexCount, renderNodeDatas.length, 0, 0, firstInstance);
        firstInstance += renderNodeDatas.length;
      }
    }
    batchLooper(opaqueRenderPassData);
    batchLooper(transRenderPassData);

    // render others
    this.renderSkybox(renderPass);

    // end render pass
    renderPass.end();
  }
  private renderSkybox(renderPass: GPURenderPassEncoder){
    const { uniqueSkyBox } = SkyBoxInfo.getInstance();
    if(!uniqueSkyBox) return;

    const { hdrRef } = uniqueSkyBox;
    const webGpuSkyBoxTextures = AssetCache.getInstance().getWebGpuSkyBoxTextures(hdrRef);
    if(!webGpuSkyBoxTextures) return;
    const { skyBoxBindGroup } = webGpuSkyBoxTextures.webGpuResource;

    const gpuSkybox = WebGPUSkybox.getInstance();
    const { renderPipeline, vertexBuffer, indexBuffer, indexCount, indexType } = gpuSkybox.webGpuResource;
    renderPass.setPipeline(renderPipeline);
    renderPass.setBindGroup(0, this._sceneFrameData.cameraBindGroup);
    renderPass.setBindGroup(1, skyBoxBindGroup);
    renderPass.setVertexBuffer(0, vertexBuffer);
    renderPass.setIndexBuffer(indexBuffer, indexType);
    renderPass.drawIndexed(indexCount, 1, 0, 0, 0);
  }
  public getReport(){
    const renderPipelineCount = this._sceneRenderPipeline.getRenderPipelineCount();
    return {
      renderPipelineCount
    }
  }
  
}
