import type { AssetProperty } from "@shot-engine/types";
import { type HdrAssetInspector } from "../../../../global-state/slices/inspector-slice";
import { ButtonRow, CheckBox, RawImage, TextRow } from "./components";
import { cloneDeep } from "lodash";
import { useEffect, useState } from "react";
import { useAppDispatch } from "../../../../global-state/hooks";
import { inspectAssetThunk } from "../../../../global-state/thunks/inspector-thunks";
import { emitAssetChanged } from "../../../../global-state/slices/asset-cache-slice";

export function HdrAssetInspector(props: { inspector: HdrAssetInspector }){
    const { assetInfo } = props.inspector;

    return (
        <div className="flex flex-col gap-1 flex-1 p-1 overflow-auto scrollbar-thin">
            <TextRow label="Id" content={assetInfo.uuid}/>
            <HdrAsset inspector={props.inspector}/>
        </div>
    );
}
function HdrAsset(props: { inspector: HdrAssetInspector }){
    const { assetInfo, hdrAsset } = props.inspector;
    const property = JSON.parse(assetInfo.property) as AssetProperty.Hdr;
    const [hdrProperty, setHdrProperty] = useState(property);
    const [saving, setSaving] = useState(false);
    const dispatch = useAppDispatch();
    useEffect(() => {
        let cancelled = false;
        if(!saving) return;
        const save = async () => {
            await window.api.assetManager.updateAssetPropertyByUuid(
                props.inspector.assetInfo.uuid,
                JSON.stringify(hdrProperty)
            );
            if(cancelled) return;
            setSaving(false);
            dispatch(inspectAssetThunk({ assetInfo }));
            dispatch(emitAssetChanged());
        }
        save();
        return () => {
            cancelled = true;
        }
    }, [saving])

    return (
        <>
            <RawImage ktx2={hdrAsset.hdrKtx2}/>
            <HdrModifier
                hdrProperty={hdrProperty}
                onChange={(value) => {
                    setHdrProperty(value);
                }}
            />
            {
                !saving ?
                <ButtonRow buttons={[
                    {
                        label: "Apply",
                        onClick: () => {
                            setSaving(true);
                        }
                    }
                ]}/> :
                <span>Saving...</span>
            }
        </>
    );
}
function HdrModifier(props: {
    hdrProperty: AssetProperty.Hdr,
    onChange: (hdrProperty: AssetProperty.Hdr) => void
}){
    const { hdrProperty, onChange } = props;
    const hdrPropertyClone = cloneDeep(hdrProperty);

    return (
        <>
            <CheckBox label="Flip Y"
                value={hdrProperty.flipY}
                onChange={(value) => {
                    hdrPropertyClone.flipY = value;
                    onChange(hdrPropertyClone);
                }}
            />
            <CheckBox label="Generate mipmaps"
                value={hdrProperty.generateMipmaps}
                onChange={(value) => {
                    hdrPropertyClone.generateMipmaps = value;
                    onChange(hdrPropertyClone);
                }}
            />
            <CheckBox label="sRGB"
                value={hdrProperty.sRGB}
                onChange={(value) => {
                    hdrPropertyClone.sRGB = value;
                    onChange(hdrPropertyClone);
                }}
            />
        </>
    );
}
