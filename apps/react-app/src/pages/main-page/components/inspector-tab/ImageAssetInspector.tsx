import { useEffect, useState } from "react";
import { type ImageAssetInspector } from "../../../../global-state/slices/inspector-slice";
import { ButtonRow, CheckBox, RawImage, Selection, TextRow } from "./components";
import type { AssetProperty, ImageAsset } from "@shot-engine/types";
import { cloneDeep } from "lodash";
import { useAppDispatch } from "../../../../global-state/hooks";
import { inspectAssetThunk } from "../../../../global-state/thunks/inspector-thunks";
import { emitAssetChanged } from "../../../../global-state/slices/asset-cache-slice";

export function ImageAssetInspector(props: { inspector: ImageAssetInspector }){
    const { assetInfo } = props.inspector;
    return (
        <div className="flex flex-col gap-1 flex-1 p-1 overflow-auto scrollbar-thin">
            <TextRow label="Id" content={assetInfo.uuid}/>
            <AssetImage inspector={props.inspector}/>
        </div>
    );
}
function AssetImage(props: { inspector: ImageAssetInspector }){
    const { assetInfo, imageAsset } = props.inspector;
    const property = JSON.parse(assetInfo.property) as AssetProperty.Image;
    const [imageProperty, setImageProperty] = useState(property);
    const [saving, setSaving] = useState(false);
    const dispatch = useAppDispatch();
    const getDefaultImageProperty = (type: AssetProperty.Image["imageType"]): AssetProperty.Image => {
        if(type === "NormalMap"){
            return {
                type: "image",
                imageType: "NormalMap",
                sRGB: false,
                flipY: false,
                wrapModeS: "REPEAT",
                wrapModeT: "REPEAT",
                filterMode: "LINEAR",
                generateMipmaps: true,
            };
        }
        return {
            type: "image",
            imageType: "Texture",
            flipY: false,
            wrapModeS: "REPEAT",
            wrapModeT: "REPEAT",
            filterMode: "LINEAR",
            generateMipmaps: true,
            sRGB: true,
        };
    }
    useEffect(() => {
        let cancelled = false;
        if(!saving) return;
        const save = async () => {
            await window.api.assetManager.updateAssetPropertyByUuid(
                props.inspector.assetInfo.uuid,
                JSON.stringify(imageProperty)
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
            <RawImage ktx2={imageAsset.ktx2}/>
            <Selection
                label="Image type"
                value={imageProperty.imageType}
                options={[
                    { label: "Texture", value: "Texture" },
                    { label: "Normal Map", value: "NormalMap" },
                ]}
                onChange={(value) => {
                    setImageProperty(getDefaultImageProperty(value));
                }}
            />
            {
                imageProperty.imageType === "Texture" &&
                <TextureModifier
                    imageAsset={imageAsset}
                    textureProperty={imageProperty}
                    onChange={(value) => {
                        setImageProperty(value);
                    }}
                />
            }
            {
                imageProperty.imageType === "NormalMap" &&
                <NormalMapModifier
                    imageAsset={imageAsset}
                    textureProperty={imageProperty}
                    onChange={(value) => {
                        setImageProperty(value);
                    }}
                />
            }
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
function TextureModifier(props: {
    imageAsset: ImageAsset,
    textureProperty: AssetProperty.Image,
    onChange: (textureProperty: AssetProperty.Image) => void
}){
    const { imageAsset, textureProperty, onChange } = props;
    const texturePropertyClone = cloneDeep(textureProperty);

    return(
        <>
            <Selection label="Wrap mode S"
                value={textureProperty.wrapModeS}
                options={[
                    { label: "REPEAT", value: "REPEAT" },
                    { label: "CLAMP", value: "CLAMP" },
                    { label: "MIRROR", value: "MIRROR" },
                ]}
                onChange={(value) => {
                    texturePropertyClone.wrapModeS = value;
                    onChange(texturePropertyClone);
                }}
            />
            <Selection label="Wrap mode T"
                value={textureProperty.wrapModeT}
                options={[
                    { label: "REPEAT", value: "REPEAT" },
                    { label: "CLAMP", value: "CLAMP" },
                    { label: "MIRROR", value: "MIRROR" },
                ]}
                onChange={(value) => {
                    texturePropertyClone.wrapModeT = value;
                    onChange(texturePropertyClone);
                }}
            />
            <Selection label="Filter mode"
                value={textureProperty.filterMode}
                options={[
                    { label: "NONE", value: "NONE" },
                    { label: "LINEAR", value: "LINEAR" },
                ]}
                onChange={(value) => {
                    texturePropertyClone.filterMode = value;
                    onChange(texturePropertyClone);
                }}
            />
            <CheckBox label="Flip Y"
                value={textureProperty.flipY}
                onChange={(value) => {
                    texturePropertyClone.flipY = value;
                    onChange(texturePropertyClone);
                }}
            />
            <CheckBox label="Generate mipmaps"
                value={textureProperty.generateMipmaps}
                onChange={(value) => {
                    texturePropertyClone.generateMipmaps = value;
                    onChange(texturePropertyClone);
                }}
            />
            <CheckBox label="sRGB"
                value={textureProperty.sRGB}
                onChange={(value) => {
                    texturePropertyClone.sRGB = value;
                    onChange(texturePropertyClone);
                }}
            />
            <TextRow label="Has alpha"
                content={`${imageAsset.hasAlpha}`}
            />
        </>
    );
}
function NormalMapModifier(props: {
    imageAsset: ImageAsset,
    textureProperty: AssetProperty.Image,
    onChange: (textureProperty: AssetProperty.Image) => void
}){
    const { textureProperty, onChange } = props;
    const texturePropertyClone = cloneDeep(textureProperty);

    return(
        <>
            <Selection label="Wrap mode S"
                value={textureProperty.wrapModeS}
                options={[
                    { label: "REPEAT", value: "REPEAT" },
                    { label: "CLAMP", value: "CLAMP" },
                    { label: "MIRROR", value: "MIRROR" },
                ]}
                onChange={(value) => {
                    texturePropertyClone.wrapModeS = value;
                    onChange(texturePropertyClone);
                }}
            />
            <Selection label="Wrap mode T"
                value={textureProperty.wrapModeT}
                options={[
                    { label: "REPEAT", value: "REPEAT" },
                    { label: "CLAMP", value: "CLAMP" },
                    { label: "MIRROR", value: "MIRROR" },
                ]}
                onChange={(value) => {
                    texturePropertyClone.wrapModeT = value;
                    onChange(texturePropertyClone);
                }}
            />
            <Selection label="Filter mode"
                value={textureProperty.filterMode}
                options={[
                    { label: "NONE", value: "NONE" },
                    { label: "LINEAR", value: "LINEAR" },
                ]}
                onChange={(value) => {
                    texturePropertyClone.filterMode = value;
                    onChange(texturePropertyClone);
                }}
            />
            <CheckBox label="Flip Y"
                value={textureProperty.flipY}
                onChange={(value) => {
                    texturePropertyClone.flipY = value;
                    onChange(texturePropertyClone);
                }}
            />
            <CheckBox label="Generate mipmaps"
                value={textureProperty.generateMipmaps}
                onChange={(value) => {
                    texturePropertyClone.generateMipmaps = value;
                    onChange(texturePropertyClone);
                }}
            />
        </>
    );
}

