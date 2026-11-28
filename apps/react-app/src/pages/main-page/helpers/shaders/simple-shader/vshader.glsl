#version 300 es

layout (std140) uniform Matrices{
    mat4 u_vpMat4;
    mat4 u_viewMat4;
};
uniform mat4 u_modelMat4;
uniform mat3 u_normalMat4;
layout (location = 0) in vec3 a_position;
layout (location = 1) in vec3 a_normal;
layout (location = 2) in vec2 a_uv;
out vec3 v_worldPos;
out vec3 v_worldNormal;
out vec2 v_uv;
void main(){
    vec4 worldPos = u_modelMat4 * vec4(a_position, 1.0);
    gl_Position = u_vpMat4 * worldPos;
    
    vec3 N = a_normal;
    N = normalize(u_normalMat4 * N);

    v_worldPos = vec3(worldPos);
    v_worldNormal = N;
    v_uv = a_uv;
}