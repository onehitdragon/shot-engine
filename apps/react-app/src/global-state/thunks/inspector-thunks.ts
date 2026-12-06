import { createAsyncThunk } from "@reduxjs/toolkit"
import type { AppDispatch, RootState } from "../store"
import { showInspector } from "../slices/inspector-slice"
import type { AssetManager, FontAsset, FontAssetBakeSetting, HdrAsset, ImageAsset, MaterialAsset, MeshAsset, OtherAsset, PrefabAsset, ProjectSettingAsset, SceneAsset, TextAsset } from "@shot-engine/types";

export const inspectAssetThunk = createAsyncThunk
<
    void,
    {
        assetInfo: AssetManager.AssetInfo
    },
    {
        dispatch: AppDispatch,
        state: RootState
    }
>
(
    "inspector/inspectAsset",
    async ({ assetInfo }, { dispatch, rejectWithValue }) => {
        try{
            if(assetInfo.type === "other"){
                const asset = await window.api.assetManager.getAssetFromUuid(assetInfo.uuid, "other");
                if(!asset) throw "asset is bad";
                dispatch(showInspector({ inspector: {
                    type: "other",
                    content: (asset as OtherAsset).content
                } }));
                return;
            }
            if(assetInfo.type === "text"){
                const asset = await window.api.assetManager.getAssetFromUuid(assetInfo.uuid, "text");
                if(!asset) throw "asset is bad";
                dispatch(showInspector({ inspector: {
                    type: "text",
                    assetInfo,
                    textAsset: asset as TextAsset
                } }));
                return;
            }
            if(assetInfo.type === "image"){
                const asset = await window.api.assetManager.getAssetFromUuid(assetInfo.uuid, "image");
                if(!asset) throw "asset is bad";
                dispatch(showInspector({ inspector: {
                    type: "image",
                    assetInfo,
                    imageAsset: asset as ImageAsset
                } }));
                return;
            }
            if(assetInfo.type === "material"){
                const asset = await window.api.assetManager.getAssetFromUuid(assetInfo.uuid, "material");
                if(!asset) throw "asset is bad";
                dispatch(showInspector({ inspector: {
                    type: "material",
                    assetInfo,
                    materialAsset: asset as MaterialAsset
                } }));
                return;
            }
            if(assetInfo.type === "mesh"){
                const asset = await window.api.assetManager.getAssetFromUuid(assetInfo.uuid, "mesh");
                if(!asset) throw "asset is bad";
                dispatch(showInspector({ inspector: {
                    type: "mesh",
                    assetInfo,
                    meshAsset: asset as MeshAsset
                } }));
                return;
            }
            if(assetInfo.type === "prefab"){
                const asset = await window.api.assetManager.getAssetFromUuid(assetInfo.uuid, "prefab");
                if(!asset) throw "asset is bad";
                dispatch(showInspector({ inspector: {
                    type: "prefab",
                    assetInfo,
                    prefabAsset: asset as PrefabAsset
                } }));
                return;
            }
            if(assetInfo.type === "scene"){
                const asset = await window.api.assetManager.getAssetFromUuid(assetInfo.uuid, "scene");
                if(!asset) throw "asset is bad";
                dispatch(showInspector({ inspector: {
                    type: "scene",
                    assetInfo,
                    sceneAsset: asset as SceneAsset
                } }));
                return;
            }
            if(assetInfo.type === "hdr"){
                const asset = await window.api.assetManager.getAssetFromUuid(assetInfo.uuid, "hdr");
                dispatch(showInspector({ inspector: {
                    type: "hdr",
                    assetInfo,
                    hdrAsset: asset as HdrAsset
                } }));
                return;
            }
            if(assetInfo.type === "setting"){
                const asset = await window.api.assetManager.getAssetFromUuid(assetInfo.uuid, "setting");
                dispatch(showInspector({ inspector: {
                    type: "setting",
                    assetInfo,
                    projectSettingAsset: asset as ProjectSettingAsset
                } }));
                return;
            }
            if(assetInfo.type === "font"){
                const asset = await window.api.assetManager.getAssetFromUuid(assetInfo.uuid, "font");
                dispatch(showInspector({ inspector: {
                    type: "font",
                    assetInfo,
                    fontAsset: asset as FontAsset
                } }));
                return;
            }
        }
        catch(err){
            await window.api.showError(String(err));
            rejectWithValue(err);
        }
    }
);

export const bakeFontFileThunk = createAsyncThunk
<
    void,
    {
        assetInfo: AssetManager.AssetInfo,
        fontAssetBakeSetting: FontAssetBakeSetting,
        complete?: () => void
    },
    {
        dispatch: AppDispatch,
        state: RootState
    }
>
(
    "inspector/bakeFontFileThunk",
    async ({ assetInfo, fontAssetBakeSetting, complete }, { rejectWithValue }) => {
        try{
            await window.api.assetManager.bakeFontAsset(assetInfo.uuid, fontAssetBakeSetting);
            complete?.();
        }
        catch(err){
            await window.api.showError(String(err));
            rejectWithValue(err);
        }
    }
);
