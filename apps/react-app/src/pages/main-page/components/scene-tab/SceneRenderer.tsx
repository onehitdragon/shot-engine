import { ComponentHelper, type MaterialAsset, type MeshAsset, type MeshRenderer, type SkinnedMeshRenderer } from "@shot-engine/types";
import { GizmoOrbitCameraInfo } from "../../../../global-state/thunks/gizmo-orbit-camera-thunk";
import { Mat3, Mat4, Vec3 } from "@shot-engine/math";
import { WebGPUMesh } from "../../helpers/resource-manager-helper/WebGPUMesh";
import { WebGPUMaterial } from "../../helpers/resource-manager-helper/WebGPUMaterial";
import { LightInfo } from "../../helpers/asset-cache/LightInfo";
import { NodesInfo } from "../../../../global-state/thunks/go-tree-thunks";
import { type NodeState } from "../../../../global-state/slices/go-tree-slice";
import { AssetCache } from "../../helpers/asset-cache/asset-cache";
import { WebGPURenderer } from "../../helpers/resource-manager-helper/WebGPURenderer";
import { SkyBoxInfo } from "../../helpers/asset-cache/SkyBoxInfo";
import { WebGPUSkinnedMesh } from "../../helpers/resource-manager-helper/WebGPUSkinnedMesh";
import { WebGPUSkinnedMeshCache } from "../../helpers/asset-cache/WebGPUSkinnedMeshCache";

export type RenderCameraData = {
  vpMat4: Mat4,
  projMat4: Mat4,
  viewMat4: Mat4,
  positon: Vec3
}
export type RenderInstanceData = {
  modelMat4: Mat4,
  normalMat3: Mat3
}
export type RenderNodeData = {
  node: NodeState,
  rendererComponent: MeshRenderer | SkinnedMeshRenderer,
  meshAsset: MeshAsset,
  primitive: MeshAsset["primitives"][0],
  materialAsset: MaterialAsset,
  distanceToCam: number,
  transforms: {
    modelMat4: Mat4,
    normalMat3: Mat3
  },
  gpuResource: {
    webGpuMesh: WebGPUMesh,
    webGpuMaterial: WebGPUMaterial
  },
  skinned?: {
    skinMatrices: Float32Array,
    webGpuSkinnedMesh: WebGPUSkinnedMesh,
  }
  info: {
    meshName: string,
    primitiveIndex: number,
    materialName: string,
  }
}
export type RenderBatchData = {
  primitive: RenderNodeData["primitive"],
  materialAsset: RenderNodeData["materialAsset"],
  gpuResource: RenderNodeData["gpuResource"],
  skinned?: RenderNodeData["skinned"],
  renderNodeDatas: RenderNodeData[],
  info: RenderNodeData["info"]
}
export type RenderPassData = {
  nodes: RenderNodeData[],
  batchs: RenderBatchData[],
}
export class SceneRenderer{
  private static _instance: SceneRenderer;
  public static getInstance(){
    if(!this._instance) this._instance = new SceneRenderer();
    return this._instance;
  }
  private _renderCameraData: RenderCameraData;
  private _renderInstanceDatas: RenderInstanceData[];
  private _opaquePass: RenderPassData;
  private _transPass: RenderPassData;
  private constructor(){
    this._renderCameraData = {
      vpMat4: new Mat4(),
      projMat4: new Mat4(),
      viewMat4: new Mat4(),
      positon: new Vec3()
    }
    this._renderInstanceDatas = [];
    this._opaquePass = {
      nodes: [],
      batchs: [],
    };
    this._transPass = {
      nodes: [],
      batchs: [],
    };
  }
  private prepareReset(){
    this._renderInstanceDatas = [];
    this._opaquePass = {
      nodes: [],
      batchs: [],
    };
    this._transPass = {
      nodes: [],
      batchs: [],
    };
  }
  private prepareRenderCameraData(){
    this._renderCameraData = {
      vpMat4: GizmoOrbitCameraInfo.getInstance().vpMat4,
      projMat4: GizmoOrbitCameraInfo.getInstance().clipMat4,
      viewMat4: GizmoOrbitCameraInfo.getInstance().viewMat4,
      positon: GizmoOrbitCameraInfo.getInstance().worldPos,
    }
  }
  private prepareRenderNodes(nodes: NodeState[]){
    const camPos = GizmoOrbitCameraInfo.getInstance().worldPos;
    for(const node of nodes){
      // get renderer component
      let rendererComponent: MeshRenderer | SkinnedMeshRenderer | undefined
        = ComponentHelper.FindComponentByType(node.components, "MeshRenderer");
      if(!rendererComponent){
        rendererComponent = ComponentHelper.FindComponentByType(node.components, "SkinnedMeshRenderer");
      }
      if(!rendererComponent) continue;

      // get mesh + materials asset
      const { meshRef, materialRefs } = rendererComponent;
      if(!meshRef) continue;
      const meshName = AssetCache.getInstance().getAssetCache(meshRef)?.assetInfo.name;
      if(!meshName) continue;
      const meshAsset = AssetCache.getInstance().getMeshAssetCache(meshRef);
      if(!meshAsset) continue;
      const webGpuMeshes = AssetCache.getInstance().getWebGpuMeshes(meshRef);
      if(!webGpuMeshes) continue;
      const materialNames: string[] = [];
      const materialAssets: MaterialAsset[] = [];
      const webGpuMaterials: WebGPUMaterial[] = [];
      for(const materialRef of materialRefs){
        if(!materialRef) continue;
        const materialName = AssetCache.getInstance().getAssetCache(materialRef)?.assetInfo.name;
        if(!materialName) continue;
        const materialAsset = AssetCache.getInstance().getMaterialAssetCache(materialRef);
        if(!materialAsset) continue;
        const webGpuMaterial = AssetCache.getInstance().getWebGpuMaterial(materialRef);
        if(!webGpuMaterial) continue;
        materialNames.push(materialName);
        materialAssets.push(materialAsset);
        webGpuMaterials.push(webGpuMaterial);
      }

        // parepe transform data
      let modelMat4 = NodesInfo.getInstance().nodeInfos.get(node.id)?.worldMatrix;
      if(!modelMat4) continue;
      const normalMat3 = Mat3.NormalFromMat4(new Mat3(), modelMat4);

      // create joint * invBind matrices
      let skinMatrices = new Float32Array();
      if(rendererComponent.type === "SkinnedMeshRenderer"){
        const { invBindPoseMatrices } = meshAsset;
        const { jointRefs } = rendererComponent;
        if(jointRefs.length !== invBindPoseMatrices.length / 16){
          console.log(`${node.name} jointRefs.length !== invBindPoseMatrices.length`);
          continue;
        }

        // helper
        const getInvBindPoseMatrix = (out: Mat4, index: number) => {
          const offset = index * 16;
          out.values[0] = invBindPoseMatrices[offset + 0];
          out.values[1] = invBindPoseMatrices[offset + 1];
          out.values[2] = invBindPoseMatrices[offset + 2];
          out.values[3] = invBindPoseMatrices[offset + 3];
          out.values[4] = invBindPoseMatrices[offset + 4];
          out.values[5] = invBindPoseMatrices[offset + 5];
          out.values[6] = invBindPoseMatrices[offset + 6];
          out.values[7] = invBindPoseMatrices[offset + 7];
          out.values[8] = invBindPoseMatrices[offset + 8];
          out.values[9] = invBindPoseMatrices[offset + 9];
          out.values[10] = invBindPoseMatrices[offset + 10];
          out.values[11] = invBindPoseMatrices[offset + 11];
          out.values[12] = invBindPoseMatrices[offset + 12];
          out.values[13] = invBindPoseMatrices[offset + 13];
          out.values[14] = invBindPoseMatrices[offset + 14];
          out.values[15] = invBindPoseMatrices[offset + 15];
        }

        // create skinMatrices
        skinMatrices = new Float32Array(jointRefs.length * 16);
        let offset = 0;
        const skinMat4 = new Mat4();
        for(let i = 0; i < jointRefs.length; i++){
          const jointRef = jointRefs[i];
          if(!jointRef) Mat4.Identity(skinMat4);
          else{
            const worldJoint = NodesInfo.getInstance().nodeInfos.get(jointRef)?.worldMatrix;
            if(!worldJoint) Mat4.Identity(skinMat4);
            else{
              getInvBindPoseMatrix(skinMat4, i);
              Mat4.Multiply(skinMat4, worldJoint, skinMat4);
            }
          }
          skinMatrices.set(skinMat4.values, offset);
          offset += 16;
        }

        // set model + normal matrix to identity
        modelMat4 = new Mat4();
        Mat4.Identity(modelMat4);
        Mat3.Identity(normalMat3);
      }

      // get distance to cam
      const nodeWordPos = NodesInfo.getInstance().getWorldPos(node.id);
      if(!nodeWordPos) continue;
      const distanceToCam = Vec3.SquaredDistance(camPos, nodeWordPos);

      // create RenderNodeData
      const { primitives } = meshAsset;
      for(
        let i = 0;
        i < primitives.length && i < webGpuMeshes.length && i < materialAssets.length;
        i++
      ){
        const primitive = primitives[i];
        const webGpuMesh = webGpuMeshes[i];
        const materialName = materialNames[i];
        const materialAsset = materialAssets[i];
        const webGpuMaterial = webGpuMaterials[i];
        const renderNodeData: RenderNodeData = {
          node,
          rendererComponent,
          skinned: skinMatrices.length > 0 ? {
            skinMatrices,
            webGpuSkinnedMesh: WebGPUSkinnedMeshCache.getInstance().createWebGPUSkinnedMesh(
              meshRef + i, webGpuMesh, node.id, node.name
            ),
          } : undefined,
          meshAsset,
          primitive,
          materialAsset,
          distanceToCam,
          transforms: {
            modelMat4,
            normalMat3
          },
          gpuResource: {
            webGpuMesh,
            webGpuMaterial
          },
          info: {
            meshName,
            primitiveIndex: i,
            materialName
          }
        }
        if(materialAsset.transparent === "blend") this._transPass.nodes.push(renderNodeData);
        else this._opaquePass.nodes.push(renderNodeData);
      }
    }
    // sort
    this._transPass.nodes.sort((a, b) => b.distanceToCam - a.distanceToCam);
  }
  private prepareBatch(){
    const primitiveIdMap = new Map<RenderBatchData["primitive"], number>();
    const materialIdMap = new Map<RenderBatchData["materialAsset"], number>();
    let primitiveIdCount = -1;
    let materialIdCount = -1;

    // helpers
    const getPrimitiveId = (primitive: RenderBatchData["primitive"]) => {
      let added = primitiveIdMap.get(primitive);
      if(added === undefined){
        primitiveIdCount++;
        primitiveIdMap.set(primitive, primitiveIdCount);
        added = primitiveIdCount;
      }
      return added;
    }
    const getMaterialId = (material: RenderBatchData["materialAsset"]) => {
      let added = materialIdMap.get(material);
      if(added === undefined){
        materialIdCount++;
        materialIdMap.set(material, materialIdCount);
        added = materialIdCount;
      }
      return added;
    }
    const getBatchId = (primitive: RenderBatchData["primitive"], material: RenderBatchData["materialAsset"]) => {
      const primitiveId = getPrimitiveId(primitive);
      const materialId = getMaterialId(material);
      if(primitiveId > 1048575) console.warn("too many mesh");
      if(materialId > 4095) console.warn("too many material");
      return (primitiveId << 12) | materialId;
    }
    const resetId = () => {
      primitiveIdMap.clear();
      materialIdMap.clear();
      primitiveIdCount = -1;
      materialIdCount = -1;
    }

    // batch opaque
    const opaqueBatchMap = new Map<number, RenderBatchData>();
    const skinnedBatchs: RenderBatchData[] = [];
    for(const renderNodeData of this._opaquePass.nodes){
      const { primitive, materialAsset, gpuResource, info, skinned } = renderNodeData;
      if(skinned){
        const batch: RenderBatchData = {
          primitive,
          materialAsset,
          gpuResource,
          renderNodeDatas: [renderNodeData],
          skinned,
          info
        };
        skinnedBatchs.push(batch);
        continue;
      }

      const batchId = getBatchId(primitive, materialAsset);
      let batch = opaqueBatchMap.get(batchId);
      if(!batch){
        batch = {
          primitive,
          materialAsset,
          gpuResource,
          renderNodeDatas: [renderNodeData],
          info
        };
        opaqueBatchMap.set(batchId, batch);
      }
      else{
        batch.renderNodeDatas.push(renderNodeData);
      }
    }
    for(const batch of skinnedBatchs){
      this._opaquePass.batchs.push(batch);
      for(const { transforms } of batch.renderNodeDatas){
        this._renderInstanceDatas.push({
          modelMat4: transforms.modelMat4,
          normalMat3: transforms.normalMat3,
        });
      }
    }
    for(const batch of opaqueBatchMap.values()){
      this._opaquePass.batchs.push(batch);
      for(const { transforms } of batch.renderNodeDatas){
        this._renderInstanceDatas.push({
          modelMat4: transforms.modelMat4,
          normalMat3: transforms.normalMat3,
        });
      }
    }
    resetId();

    // batch transparent
    let prevBatchId: number | undefined = undefined;
    for(const renderNodeData of this._transPass.nodes){
      const { primitive, materialAsset, gpuResource, transforms, info, skinned } = renderNodeData;
      if(skinned){
        this._transPass.batchs.push({
          primitive,
          materialAsset,
          gpuResource,
          renderNodeDatas: [renderNodeData],
          skinned,
          info
        });
        prevBatchId = undefined;
        this._renderInstanceDatas.push({
          modelMat4: transforms.modelMat4,
          normalMat3: transforms.normalMat3,
        });
        continue;
      }

      const batchId = getBatchId(primitive, materialAsset);
      if(batchId !== prevBatchId){
        this._transPass.batchs.push({
          primitive,
          materialAsset,
          gpuResource,
          renderNodeDatas: [renderNodeData],
          info
        });
        prevBatchId = batchId;
      }
      else{
        const prevBatch = this._transPass.batchs[this._transPass.batchs.length - 1];
        prevBatch.renderNodeDatas.push(renderNodeData);
      }
      this._renderInstanceDatas.push({
        modelMat4: transforms.modelMat4,
        normalMat3: transforms.normalMat3,
      });
    }
    resetId();

    // end
  }
  private prepareLights(nodes: NodeState[]){
    LightInfo.getInstance().reset();
    for(const node of nodes){
      const transform = ComponentHelper.FindComponentByType(node.components, "Transform");
      if(!transform) continue;
      const light = ComponentHelper.FindComponentByType(node.components, "Light");
      if(!light) continue;
      const worldPos = NodesInfo.getInstance().getWorldPos(node.id);
      if(!worldPos) continue;
      const worldForward = NodesInfo.getInstance().getWorldAxis(node.id, "z");
      if(!worldForward) continue;
      LightInfo.getInstance().addLight(light, worldPos, worldForward);
    }
  }
  private prepareSkyBox(nodes: NodeState[]){
    SkyBoxInfo.getInstance().reset();
    for(const node of nodes){
      const skyBox = ComponentHelper.FindComponentByType(node.components, "SkyBox");
      if(!skyBox) continue;
      SkyBoxInfo.getInstance().addSkyBox(skyBox);
    }
  }
  public renderNodes(nodes: NodeState[]){
    // prepare
    this.prepareReset();
    this.prepareRenderCameraData();
    this.prepareRenderNodes(nodes);
    this.prepareBatch();
    this.prepareLights(nodes);
    this.prepareSkyBox(nodes);
    this.other();

    // render
    const webGPURenderer = WebGPURenderer.getInstance();
    const { commandEncoder, endRender } = webGPURenderer.startRender();
    webGPURenderer.writeCamera(this._renderCameraData);
    webGPURenderer.writeIntances(this._renderInstanceDatas);
    webGPURenderer.writeLight();
    webGPURenderer.skinnedPass(this._opaquePass, this._transPass, commandEncoder);
    webGPURenderer.csmShadowPass(this._opaquePass, commandEncoder);
    webGPURenderer.spotShadowPass(this._opaquePass, commandEncoder);
    webGPURenderer.scenePass(this._opaquePass, this._transPass, commandEncoder);
    endRender();
  }
  private other(){
    for(const renderNodeData of this._opaquePass.nodes){
      const {node, meshAsset} = renderNodeData;
      GlobalSceneNodeRenderer.getInstance().nodeRenderInfos.set(node.id, {
        meshAsset
      });
    }
    for(const renderNodeData of this._transPass.nodes){
      const {node, meshAsset} = renderNodeData;
      GlobalSceneNodeRenderer.getInstance().nodeRenderInfos.set(node.id, {
        meshAsset
      });
    }
  }
  public getReport(){
    const renderInstanceDataCount = this._renderInstanceDatas.length;
    const opaquePass = this._opaquePass;
    const transPass = this._transPass;
    return {
      renderInstanceDataCount,
      opaquePass,
      transPass
    };
  }
}
export class GlobalSceneNodeRenderer{
  private static _instance: GlobalSceneNodeRenderer;
  public nodeRenderInfos: Map<string, {
    meshAsset?: MeshAsset
  }>;
  static getInstance(){
    if(!this._instance) this._instance = new GlobalSceneNodeRenderer();
    return this._instance;
  }
  private constructor(){
    this.nodeRenderInfos = new Map();
  }
  public reset(){
    this.nodeRenderInfos = new Map();
  }
}
