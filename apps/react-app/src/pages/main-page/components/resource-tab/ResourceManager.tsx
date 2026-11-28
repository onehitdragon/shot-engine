import { useEffect, useState } from "react";
import { AssetCache } from "../../helpers/asset-cache/asset-cache";
import type { AssetManager, AssetType } from "@shot-engine/types";
import { SceneRenderer, type RenderBatchData } from "../scene-tab/SceneRenderer";
import { WebGPURenderer } from "../../helpers/resource-manager-helper/WebGPURenderer";

export function ResourceManager(){
  const [assetInfosByType, setAssetInfosByType] = useState<Map<AssetType, AssetManager.AssetInfo[]>>();
  const [sceneRendererReport, setSceneRendererReport] = 
    useState<ReturnType<typeof SceneRenderer.prototype.getReport>>();
  const [webGPURendererReport, setWebGPURendererReport] = 
    useState<ReturnType<typeof WebGPURenderer.prototype.getReport>>();

  useEffect(() => {
    const task = () => {
      const { assetInfosByType } = AssetCache.getInstance().getReport();
      setAssetInfosByType(assetInfosByType);
      setSceneRendererReport(SceneRenderer.getInstance().getReport());
      setWebGPURendererReport(WebGPURenderer.getInstance().getReport());
    }
    const intervalId = setInterval(task, 500);
    return () => {
      clearInterval(intervalId);
    }
  }, []);

  return <div className='flex-1 flex overflow-hidden'>
    <div className="flex flex-col flex-1 overflow-auto scrollbar-thin p-1">
      <p className="select-none text-white text-xl font-bold">Asset</p>
      {
        assetInfosByType &&
        Array.from(assetInfosByType.entries()).map(([assetType, assetInfos]) => {
          return <AssetInfosView key={assetType} assetType={assetType} assetInfos={assetInfos}/>
        })
      }
      <p className="select-none text-white text-xl font-bold">GPU</p>
      {
        sceneRendererReport &&
        <div className="flex flex-col">
          <p className="select-none text-white">
            instances count: {sceneRendererReport.renderInstanceDataCount}
          </p>
          <p className="select-none text-white">
            opaque node: {sceneRendererReport.opaquePass.nodes.length}
          </p>
          <BatchsView name="opaque" batchs={sceneRendererReport.opaquePass.batchs}/>
          <p className="select-none text-white">
            transparent node: {sceneRendererReport.transPass.nodes.length}
          </p>
          <BatchsView name="transparent" batchs={sceneRendererReport.transPass.batchs}/>
        </div>
      }
      {
        webGPURendererReport &&
        <div className="flex flex-col">
          <p className="select-none text-white">
            render pipeline count: {webGPURendererReport.renderPipelineCount}
          </p>
        </div>
      }
    </div>
  </div>;
}
function AssetInfosView(props: { assetType: AssetType, assetInfos: AssetManager.AssetInfo[] }){
  const { assetType, assetInfos } = props;
  return <div className="flex flex-col">
    <p className="select-none text-white">{assetType} count: {assetInfos.length}</p>
    <div className="flex flex-col ml-2">
      {
        assetInfos.map(assetInfo => {
          return <div key={assetInfo.uuid}>
            <span className="select-none text-white">
              - ({assetInfo.uuid}) | {assetInfo.name}
            </span>
          </div>
        })
      }
    </div>
  </div>
}
function BatchsView(props: { name: string, batchs: RenderBatchData[] }){
  const { name, batchs } = props;
  return <div className="flex flex-col">
    <p className="select-none text-white">{name} batch: {batchs.length}</p>
    <div className="flex flex-col ml-2">
      {
        batchs.map(({ info, renderNodeDatas }, index) => {
          return <div key={index}>
            <span className="select-none text-white">
              - {info.meshName} | {info.primitiveIndex} | {info.materialName} | {renderNodeDatas.length}
            </span>
          </div>
        })
      }
    </div>
  </div>
}
