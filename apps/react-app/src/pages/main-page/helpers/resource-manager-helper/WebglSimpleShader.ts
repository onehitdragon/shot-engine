import { WebglHelper } from "./WebglHelper";
import simpleShadingVShaderSource from "../shaders/simple-shader/vshader.glsl?raw";
import simpleShadingFShaderSource from "../shaders/simple-shader/fshader.glsl?raw";
import simpleSkinShadingVShaderSource from "../shaders/simple-shader/vshader-skin.glsl?raw";
import type { WebglMeshVBOs } from "./WebglMeshVBOs";
import type { MeshAsset, SimpleMaterialAsset } from "@shot-engine/types";
import { v4 as uuidv4 } from "uuid";
import { WebglMesh } from "./WebglMesh";
import type { RenderNodeData } from "../../components/scene-tab/SceneRenderer";
import { LightInfo } from "../asset-cache/LightInfo";

type ShaderContext = {
    program: WebGLProgram,
    // vertex
    u_normalMat4Loc: WebGLUniformLocation,
    u_modelMat4Loc: WebGLUniformLocation,
    // fragment
    u_colorLoc: WebGLUniformLocation,
    u_transparentModeLoc: WebGLUniformLocation,
    u_alphaCutoffLoc: WebGLUniformLocation,
    u_cascadeShadowMapLoc: WebGLUniformLocation,
}
export class WebglSimpleShader{
    private static _instance: WebglSimpleShader;
    static getInstance(gl: WebGL2RenderingContext){
        if(!this._instance) this._instance = new WebglSimpleShader(gl);
        return this._instance;
    }
    private _vaoId: string;
    private _skinnedVAOId: string;
    private _gl: WebGL2RenderingContext;
    private _program: ShaderContext;
    // private _skinProgram: {
    //     program: WebGLProgram,
    //     u_vpMatrixLoc: WebGLUniformLocation,
    //     u_invBindPoseMatrixLoc: WebGLUniformLocation
    //     u_jointMatrixLoc: WebGLUniformLocation,
    //     a_PositionLoc: number,
    //     a_WeightLoc: number,
    //     a_JointLoc: number,
    //     u_color: WebGLUniformLocation,
    // };
    private constructor(gl: WebGL2RenderingContext){
        this._vaoId = uuidv4();
        this._skinnedVAOId = uuidv4();
        this._gl = gl;

        const simpleProgram = WebglHelper.createProgram(gl,
            [
                {
                    type: gl.VERTEX_SHADER,
                    source: simpleShadingVShaderSource
                },
                {
                    type: gl.FRAGMENT_SHADER,
                    source: simpleShadingFShaderSource
                },
            ]
        )
        this._program = {
            program: simpleProgram,
            u_normalMat4Loc: WebglHelper.getUniformLocation(gl, simpleProgram, "u_normalMat4"),
            u_modelMat4Loc: WebglHelper.getUniformLocation(gl, simpleProgram, "u_modelMat4"),
            u_transparentModeLoc: WebglHelper.getUniformLocation(gl, simpleProgram, "u_transparentMode"),
            u_alphaCutoffLoc: WebglHelper.getUniformLocation(gl, simpleProgram, "u_alphaCutoff"),
            u_colorLoc: WebglHelper.getUniformLocation(gl, simpleProgram, "u_color"),
            u_cascadeShadowMapLoc: WebglHelper.getUniformLocation(gl, simpleProgram, "u_cascadeShadowMap"),
        }
        const matricesBLockIndex = WebglHelper.getUniformBlockIndex(gl, simpleProgram, "Matrices");
        const lightsBLockIndex = WebglHelper.getUniformBlockIndex(gl, simpleProgram, "Lights");
        gl.uniformBlockBinding(simpleProgram, matricesBLockIndex, 0);
        gl.uniformBlockBinding(simpleProgram, lightsBLockIndex, 1);

        // const skinProgram = WebglHelper.createProgram(
        //     gl,
        //     [
        //         { type: gl.VERTEX_SHADER, source: simpleSkinShadingVShaderSource },
        //         { type: gl.FRAGMENT_SHADER, source: simpleShadingFShaderSource },
        //     ]
        // );
        // this._skinProgram = {
        //     program: skinProgram,
        //     u_vpMatrixLoc: WebglHelper.getUniformLocation(gl, skinProgram, "u_vpMatrix"),
        //     u_invBindPoseMatrixLoc: WebglHelper.getUniformLocation(
        //         gl, skinProgram, "u_invBindPoseMatrix[0]"
        //     ),
        //     u_jointMatrixLoc: WebglHelper.getUniformLocation(
        //         gl, skinProgram, "u_jointMatrix[0]"
        //     ),
        //     a_PositionLoc: WebglHelper.getAttrLocation(gl, skinProgram, "a_Position"),
        //     a_WeightLoc: WebglHelper.getAttrLocation(gl, skinProgram, "a_Weight"),
        //     a_JointLoc: WebglHelper.getAttrLocation(gl, skinProgram, "a_Joint"),
        //     u_color: WebglHelper.getUniformLocation(gl, skinProgram, "u_color"),
        // }
    }
    private createMeshVAO(
        gl: WebGL2RenderingContext,
        primitive: MeshAsset["primitives"][0],
        meshVBOs: WebglMeshVBOs,
    ){
        const { position, normal, uv, tangent, joint, weight } = primitive.attribute;
        const vbos = meshVBOs;
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
            vbos.bindVertexVBO();
            const stride = position.itemSize + normal.itemSize + uv.itemSize + tangent.itemSize + joint.itemSize + weight.itemSize;
            gl.vertexAttribPointer(0, 3, position.type, position.normalized, stride, 0);
            gl.enableVertexAttribArray(0);
            gl.vertexAttribPointer(1, 3, normal.type, normal.normalized, stride, position.itemSize);
            gl.enableVertexAttribArray(1);
            gl.vertexAttribPointer(2, 2, uv.type, uv.normalized, stride, position.itemSize + normal.itemSize);
            gl.enableVertexAttribArray(2);
            vbos.bindIndexVBO();
        gl.bindVertexArray(null);
        return vao;
    }
    // private createSkinnedMeshVAO(primitive: MeshAsset["primitives"][0], meshVBOs: WebglMeshVBOs){
    //     const gl = this._gl;
    //     const { program, u_invBindPoseMatrixLoc, a_PositionLoc, a_WeightLoc, a_JointLoc } = this._skinProgram;
    //     const vbos = meshVBOs;
    //     const vao = gl.createVertexArray();
    //     gl.bindVertexArray(vao);
    //         vbos.bindVertexVBO();
    //         const stride = 68; // (pos, normal, uv, tangent)48bytes (weight)16bytes (joint)4bytes
    //         gl.vertexAttribPointer(a_PositionLoc, 3, gl.FLOAT, false, stride, 0);
    //         gl.enableVertexAttribArray(a_PositionLoc);
    //         gl.vertexAttribPointer(a_WeightLoc, 4, gl.FLOAT, false, stride, 44);
    //         gl.enableVertexAttribArray(a_WeightLoc);
    //         gl.vertexAttribIPointer(a_JointLoc, 4, gl.UNSIGNED_BYTE, stride, 60);
    //         gl.enableVertexAttribArray(a_JointLoc);
    //         vbos.bindIndexVBO();
    //     gl.bindVertexArray(null);

    //     gl.useProgram(program);
    //     gl.uniformMatrix4fv(u_invBindPoseMatrixLoc, false, invBindPoseMatrices);
    //     gl.useProgram(null);

    //     return vao;
    // }
    private renderMesh(renderNodeData: RenderNodeData, webglMesh: WebglMesh){
        const { primitive, materialAsset, transforms } = renderNodeData;
        const { modelMat4, normalMat3 } = transforms;
        const { transparent, alphaCutoff, color } = materialAsset as SimpleMaterialAsset;

        // get vao
        const vao = webglMesh.getMeshVAO(this._vaoId, this.createMeshVAO);

        // set uniforms
        const gl = this._gl;
        const shaderContext = this._program;
        const { program, u_modelMat4Loc, u_normalMat4Loc,
            u_transparentModeLoc, u_alphaCutoffLoc,
            u_colorLoc, u_cascadeShadowMapLoc
        } = shaderContext;
        gl.useProgram(program);
        // matrices uniforms
        gl.uniformMatrix4fv(u_modelMat4Loc, false, modelMat4.values);
        gl.uniformMatrix3fv(u_normalMat4Loc, false, normalMat3.values);
        // alpha uniforms
        if(transparent === "opaque") gl.uniform1i(u_transparentModeLoc, 0);
        else if(transparent === "mask") gl.uniform1i(u_transparentModeLoc, 1);
        else gl.uniform1i(u_transparentModeLoc, 2);
        gl.uniform1f(u_alphaCutoffLoc, alphaCutoff);
        // color uniforms
        gl.uniform4fv(u_colorLoc, color.values);
        // lights uniforms
        const shadownMap = LightInfo.getInstance().directinalShadowMapWebglTexture;
        gl.activeTexture(gl.TEXTURE31);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, shadownMap);
        gl.uniform1i(u_cascadeShadowMapLoc, 31);

        // render
        if(transparent === "blend"){
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        }
        gl.bindVertexArray(vao);
            gl.drawElements(primitive.drawMode, primitive.indexCount, primitive.indexType, 0);
        gl.bindVertexArray(null);
        gl.disable(gl.BLEND);
    }
    // private renderSkinMesh(renderNodeData: RenderNodeData, vao: WebGLVertexArrayObject){
    //     const gl = this._gl;
    //     const { program, u_vpMatrixLoc, u_jointMatrixLoc, u_color } = this._skinProgram;
    //     const vbos = meshVBOs;
    //     gl.useProgram(program);
    //     gl.uniformMatrix4fv(u_vpMatrixLoc, false, vpMat4.values);
    //     gl.uniformMatrix4fv(u_jointMatrixLoc, false, jointMatrices);
    //     gl.uniform4fv(u_color, simpleShading.color.values);

    //     if(simpleShading.transparent){
    //         gl.enable(gl.BLEND);
    //         gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    //     }
    //     gl.bindVertexArray(vao);
    //         gl.drawElements(vbos.drawMode, vbos.indexCount, vbos.indexType, 0);
    //     gl.bindVertexArray(null);
    //     gl.disable(gl.BLEND);
    // }
    public render(renderNodeData: RenderNodeData, webglMesh: WebglMesh){
        const { rendererComponent } = renderNodeData;
        if(rendererComponent.type === "MeshRenderer"){
            this.renderMesh(renderNodeData, webglMesh);
        }
        else if(rendererComponent.type === "SkinnedMeshRenderer"){
            // const vao = webglMesh.getMeshVAO(this._skinnedVAOId, this.createSkinnedMeshVAO);
            // this.renderSkinMesh(renderNodeData, vao);
        }
    }
}