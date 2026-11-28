#version 300 es

layout (std140) uniform Matrices{
    mat4 u_vpMat4;
    mat4 u_viewMat4;
};
in vec4 a_Position;
out vec3 v_WorldPos;
void main(){
    vec3 vertex = vec3(a_Position) * 1000.0;
    v_WorldPos = vertex;

    gl_Position = u_vpMat4 * vec4(vertex, 1.0);
}