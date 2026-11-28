import { useEffect, useState } from "react";
import { useAppDispatch, useAppSelector } from "../../../../global-state/hooks";
import { selectNodeRecord, selectNodes, type NodeState } from "../../../../global-state/slices/go-tree-slice";
import { type Component, type MaterialAsset } from "@shot-engine/types";
import { AssetCache } from "../../helpers/asset-cache/asset-cache";
import { SkyBoxInfo } from "../../helpers/asset-cache/SkyBoxInfo";
import { selectGizmoNodes } from "../../../../global-state/slices/gizmo-go-tree-slice";
import { GizmoControl } from "./GizmoControl";
import { WebGPURenderer } from "../../helpers/resource-manager-helper/WebGPURenderer";
import { updateAspect } from "../../../../global-state/slices/gizmo-orbit-camera-slice";
import { getSceneCanvas } from "../../helpers/resource-manager-helper/CanvasHelper";
import { GlobalSceneNodeRenderer, SceneRenderer } from "./SceneRenderer";

export function SceneWindow(){
    const nodes = useAppSelector(state => selectNodes(state));
    const nodeRecord = useAppSelector(selectNodeRecord);
    const nodeFocusedId = useAppSelector(state => state.goTree.focusedId);

    const gizmoNodes = useAppSelector(state => selectGizmoNodes(state));

    const camera = useAppSelector(state => state.gizmoOrbitCamera.camera);
    const dispatch = useAppDispatch();

    const [prepareAssetCount, setPrepareAssetCount] = useState(0);
    const assetChanged = useAppSelector(state => state.assetCache.assetChanged);

    useEffect(() => {
        // watch canvas size changed
        const canvas = getSceneCanvas();
        const observer = new ResizeObserver(() => {
            WebGPURenderer.getInstance().onCanvasResize();
            dispatch(updateAspect({ aspect: canvas.width / canvas.height }));
        });
        observer.observe(canvas);
        return () => {
            observer.disconnect();
        }
    }, []);

    useEffect(() => {
        const controller1 = new AbortController();
        const controller2 = new AbortController();
        const handler = async () => {
            const signal1 = controller1.signal;
            const signal2 = controller2.signal;

            const { componentArrs } = await prepareAsset(nodes, signal1);
            if(signal1.aborted) return;
            await prepareAsset(gizmoNodes, signal2);
            if(signal2.aborted) return;
            
            AssetCache.getInstance().deleteUnused();

            // prepareSkyBox(componentArrs);
            setPrepareAssetCount(state => state + 1);
        }
        handler();
        return () => {
            controller1.abort();
            controller2.abort();
        }
    }, [nodes, gizmoNodes, assetChanged]);

    useEffect(() => {
        if(!camera || nodes.length === 0) return;

        GlobalSceneNodeRenderer.getInstance().reset();

        const renderer = SceneRenderer.getInstance();
        renderer.renderNodes(nodes);

        // webglRenderer.renderSkyBox(
        //     GizmoOrbitCameraInfo.getInstance().viewMat4,
        //     GizmoOrbitCameraInfo.getInstance().clipMat4,
        // );

        // webglRenderer.renderGrid();

        // webglRenderer.renderAxis();

        // renderer.renderNodes(gizmoNodes);
    },[
        camera, nodes, nodeRecord, gizmoNodes, prepareAssetCount, nodeFocusedId
    ]);

    return (
        <div className="flex-1 flex relative">
            <canvas id="scene-canvas" className="w-full h-full">
                Dont supports "canvas"
            </canvas>
            <GizmoControl />
        </div>
    );
}
async function prepareAsset(nodes: NodeState[], signal: AbortSignal){
    const componentArrs: Component[][] = [];
    for(const node of nodes){
        if(signal.aborted) break;
        componentArrs.push(node.components);
    }
    for(const componentArr of componentArrs){
        for(const component of componentArr){
            if(signal.aborted) break;
            if(component.type === "MeshRenderer" || component.type === "SkinnedMeshRenderer"){
                if(component.meshRef){
                    await AssetCache.getInstance().createAssetCache(component.meshRef, "mesh");
                }
                for(const materialRef of component.materialRefs){
                    if(!materialRef) continue;
                    const cacheItem = await AssetCache.getInstance().createAssetCache(materialRef, "material");
                    if(!cacheItem) continue;
                    const materialAsset = cacheItem.asset as MaterialAsset;
                    if(materialAsset.matType === "pbr"){
                        const {
                            baseTextureRef, metallicRoughnessTextureRef, normalTextureRef,
                            emissiveTextureRef, occlusionTextureRef
                        } = materialAsset;
                        if(baseTextureRef){
                            await AssetCache.getInstance().createAssetCache(baseTextureRef, "image");
                        }
                        if(metallicRoughnessTextureRef){
                            await AssetCache.getInstance().createAssetCache(metallicRoughnessTextureRef, "image");
                        }
                        if(normalTextureRef){
                            await AssetCache.getInstance().createAssetCache(normalTextureRef, "image");
                        }
                        if(emissiveTextureRef){
                            await AssetCache.getInstance().createAssetCache(emissiveTextureRef, "image");
                        }
                        if(occlusionTextureRef){
                            await AssetCache.getInstance().createAssetCache(occlusionTextureRef, "image");
                        }
                    }
                }
            }
            if(
                component.type === "SkyBox"
            ){
                await AssetCache.getInstance().createAssetCache(component.hdrRef, "hdr");
            }
        }
    }

    return {
        componentArrs
    };
}
function prepareSkyBox(componentArrs: Component[][]){
    SkyBoxInfo.getInstance().reset();
    for(const componentArr of componentArrs){
        for(const component of componentArr){
            if(component.type === "SkyBox"){
                if(SkyBoxInfo.getInstance().uniqueSkyBox){
                    console.warn("scene contains more than 1 skybox");
                }
                SkyBoxInfo.getInstance().setSkyBox(component);
            }
        }
    }
}
