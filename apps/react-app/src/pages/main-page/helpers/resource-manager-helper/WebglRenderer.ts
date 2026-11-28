import { WebglGridShader } from "./WebglGridShader";
import { getSceneWebglContext } from "./CanvasHelper";
import { WebglSkyBoxShader } from "./WebglSkyBoxShader";
import { WebglAxisShader } from "./WebglAxisShader";
import { Mat4, Vec3, Vec4 } from "@shot-engine/math";
import type { RenderNodeData } from "../../components/scene-tab/SceneRenderer";
import type { MaterialAsset } from "@shot-engine/types";
import { WebglSimpleShader } from "./WebglSimpleShader";
import { WebglPbrShader } from "./WebglPbrShader";
import { WebglHelper } from "./WebglHelper";
import { WebglSimpleShadowShader } from "./WebglSimpleShadowShader";

export class WebglRenderer{
    private static _instance: WebglRenderer;
    static getInstance(){
        if(!this._instance) this._instance = new WebglRenderer(getSceneWebglContext());
        return this._instance;
    }
    private _gl: WebGL2RenderingContext;
    private _webglSkyBoxShader: WebglSkyBoxShader;
    private _webglGridShader: WebglGridShader;
    private _webglAxisShader: WebglAxisShader;
    private _webglResource: {
        matricesData: Float32Array,
        matricesUBO: WebGLBuffer,
        lightsData: Float32Array
        lightsUBO: WebGLBuffer,
    }
    private constructor(gl: WebGL2RenderingContext){
        this._gl = gl;
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LESS);
        this._webglGridShader = WebglGridShader.getInstance(gl);
        this._webglSkyBoxShader = WebglSkyBoxShader.getInstance(gl);
        this._webglAxisShader = WebglAxisShader.getInstance(gl);
        this._webglResource = {
            matricesData: new Float32Array(32),
            matricesUBO: WebglHelper.createUniformBuffer(gl, 128, 0), // 2 mat4 (128 bytes)
            lightsData: new Float32Array(80),
            lightsUBO: WebglHelper.createUniformBuffer(gl, 320, 1), // 12 float, 4 float, 16*4 float
        }
    }
    updateCommonMatrices(matrices: {
        vpMat4: Mat4,
        viewMat4: Mat4,
    }){
        // prepare data
        const { matricesData, matricesUBO } = this._webglResource;
        const { vpMat4, viewMat4 } = matrices;
        matricesData.set(vpMat4.values, 0);
        matricesData.set(viewMat4.values, 16);

        // upload
        const gl = this._gl;
        WebglHelper.bindUniformBuffer(gl, matricesUBO);
        gl.bufferSubData(gl.UNIFORM_BUFFER, 0, matricesData);
        WebglHelper.unbindUniformBuffer(gl);
    }
    updateCommonLights(lights: {
        directLight: {
            color: Vec3,
            intensity: number,
            dir: Vec3, // other
            hasShadow: boolean,
            bias: number,
            normalBias: number,
            softShadow: boolean,
            hasLight: boolean,
        },
        directShadow: {
            cascadeFar: Vec4,
            cascadeVPs: Mat4[],
        }
    }){
        // prepare data
        const { lightsData, lightsUBO } = this._webglResource;
        const { directLight, directShadow } = lights;
        const { color, intensity, dir, hasShadow, bias, normalBias, softShadow, hasLight } = directLight;
        const { cascadeFar, cascadeVPs } = directShadow;
        lightsData.set(color.values, 0);
        lightsData[3] = intensity;
        lightsData.set(dir.values, 4);
        lightsData[7] = hasShadow ? 1 : 0;
        lightsData[8] = bias;
        lightsData[9] = normalBias;
        lightsData[10] = softShadow ? 1 : 0;
        lightsData[11] = hasLight ? 1 : 0;
        lightsData.set(cascadeFar.values, 12);
        let offset = 16;
        for(const cascadeVP of cascadeVPs){
            lightsData.set(cascadeVP.values, offset);
            offset += 16;
        }

        // upload
        const gl = this._gl;
        WebglHelper.bindUniformBuffer(gl, lightsUBO);
        gl.bufferSubData(gl.UNIFORM_BUFFER, 0, lightsData);
        WebglHelper.unbindUniformBuffer(gl);
    }
    render(renderNodeData: RenderNodeData){
        const { node, materialAsset, gpuResource } = renderNodeData;
        const { culling, matType } = materialAsset;

        // culling
        this.culling(culling);

        // distable depth test if gizmo
        const gl = this._gl;
        if(node.id.startsWith("gizmo-")){
            gl.disable(gl.DEPTH_TEST);
        }

        // render
        if(matType === "simple"){
            WebglSimpleShader.getInstance(this._gl).render(renderNodeData, gpuResource.webglMesh);
        }
        if(matType === "pbr"){
            WebglPbrShader.getInstance(this._gl).render(renderNodeData, gpuResource.webglMesh);
        }

        // reset culling
        this.culling("none");
        // reset depth test
        gl.enable(gl.DEPTH_TEST);
    }
    renderShadow(renderNodeData: RenderNodeData, lightVPMat4: Mat4){
        const { materialAsset } = renderNodeData;
        const { matType } = materialAsset;

        // render
        if(matType === "simple"){
            WebglSimpleShadowShader.getInstance(this._gl).render(renderNodeData, lightVPMat4);
        }
        if(matType === "pbr"){
        }
    }
    renderSkyBox(viewMat4: Mat4, clipMat4: Mat4){
        this._webglSkyBoxShader.render(viewMat4, clipMat4);
    }
    renderAxis(){
        this._webglAxisShader.render();
    }
    renderGrid(){
        this._webglGridShader.render();
    }
    clear(){
        const gl = getSceneWebglContext();
        gl.clearColor(0.5, 0.5, 0.5, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    }
    debug(){
        // const gl = this._gl;
        // const w = gl.drawingBufferWidth;
        // const h = gl.drawingBufferHeight;
        // console.log(w, h);
        // const pixels = new Uint8Array(w * h * 4);
        // gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        // console.log(pixels);
    }
    private culling(culling: MaterialAsset["culling"]){
        const gl = this._gl;
        if(culling === "back"){
            gl.enable(gl.CULL_FACE);
            gl.cullFace(gl.BACK);
        }
        else if(culling === "front"){
            gl.enable(gl.CULL_FACE);
            gl.cullFace(gl.FRONT);
        }
        else{
            gl.disable(gl.CULL_FACE);
        }
    }
}