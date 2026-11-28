export class WebglHelper{
    static createProgram(
        gl: WebGL2RenderingContext,
        shaderSources: { type: number, source: string }[]
    ){
        const program = gl.createProgram();
        for(const { type, source } of shaderSources){
            const shader = this.createShader(gl, type, source);
            gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        return program;
    }
    static createShader(
        gl: WebGL2RenderingContext,
        type: number, source: string
    ){
        const shader = gl.createShader(type);
        if(shader == null) throw `Cant create shader with source: ${source}`;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if(!gl.getShaderParameter(shader, gl.COMPILE_STATUS)){
            throw `${gl.getShaderSource(shader)} ${gl.getShaderInfoLog(shader)}`;
        }
        return shader;
    }
    static injectShaderDefine(source: string, defineMacro: string){
        const versionToken = "#version 300 es";
        const index = source.indexOf(versionToken);
        if(index !== -1){
            const insertPos = index + versionToken.length;
            return source.slice(0, insertPos) + "\n" + defineMacro + "\n" + source.slice(insertPos);
        }
        return defineMacro + "\n" + source;
    }
    static getUniformLocation(gl: WebGL2RenderingContext, program: WebGLProgram, name: string){
        const u_Loc = gl.getUniformLocation(program, name);
        if(!u_Loc) throw `uniform ${name} dont exist`;
        return u_Loc;
    };
    static getUniformBlockIndex(gl: WebGL2RenderingContext, program: WebGLProgram, name: string){
        const index = gl.getUniformBlockIndex(program, name);
        if(index === gl.INVALID_INDEX) throw `uniform block ${name} dont exist`;
        return index;
    }
    static getAttrLocation(gl: WebGL2RenderingContext, program: WebGLProgram, name: string){
        const a_Loc = gl.getAttribLocation(program, name);
        if(a_Loc < 0) throw `attribute ${name} dont exist`;
        return a_Loc;
    };
    static createVertexBuffer(
        gl: WebGL2RenderingContext,
        data: AllowSharedBufferSource | null
    ){
        const buffer = gl.createBuffer();
        this.bindVertexBuffer(gl, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        this.unbindVertexBuffer(gl);
        return buffer;
    }
    static createIndexBuffer(
        gl: WebGL2RenderingContext,
        data: AllowSharedBufferSource | null
    ){
        const buffer = gl.createBuffer();
        this.bindIndexBuffer(gl, buffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.STATIC_DRAW);
        this.unbindIndexBuffer(gl);
        return buffer;
    }
    static createUniformBuffer(
        gl: WebGL2RenderingContext,
        sizeInByte: number,
        bindingPointIndex: number
    ){
        const buffer = gl.createBuffer();
        this.bindUniformBuffer(gl, buffer);
        gl.bufferData(gl.UNIFORM_BUFFER, sizeInByte, gl.STATIC_DRAW);
        gl.bindBufferBase(gl.UNIFORM_BUFFER, bindingPointIndex, buffer);
        this.unbindUniformBuffer(gl);
        return buffer;
    }
    static deleteVertexBuffer(
        gl: WebGL2RenderingContext,
        buffer: WebGLBuffer
    ){
        gl.deleteBuffer(buffer);
    }
    static deleteVertexArray(
        gl: WebGL2RenderingContext,
        vao: WebGLVertexArrayObject 
    ){
        gl.deleteVertexArray(vao);
    }
    static deleteTexture(
        gl: WebGL2RenderingContext,
        texture: WebGLTexture
    ){
        gl.deleteTexture(texture);
    }
    static deleteFramebuffer(
        gl: WebGL2RenderingContext,
        frameBuffer: WebGLFramebuffer
    ){
        gl.deleteFramebuffer(frameBuffer);
    }
    static deleteRenderbuffer(
        gl: WebGL2RenderingContext,
        renderBuffer: WebGLRenderbuffer
    ){
        gl.deleteRenderbuffer(renderBuffer);
    }
    static deleteProgram(
        gl: WebGL2RenderingContext,
        program: WebGLProgram
    ){
        gl.deleteProgram(program);
    }
    static bindVertexBuffer(gl: WebGL2RenderingContext, buffer: WebGLBuffer){
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    }
    static unbindVertexBuffer(gl: WebGL2RenderingContext){
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }
    static bindIndexBuffer(gl: WebGL2RenderingContext, buffer: WebGLBuffer){
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
    }
    static unbindIndexBuffer(gl: WebGL2RenderingContext){
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    }
    static bindUniformBuffer(gl: WebGL2RenderingContext, buffer: WebGLBuffer){
        gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
    }
    static unbindUniformBuffer(gl: WebGL2RenderingContext){
        gl.bindBuffer(gl.UNIFORM_BUFFER, null);
    }
}