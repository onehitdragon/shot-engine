#version 300 es
precision highp float;
precision highp sampler2DArray;

struct DirectLight{
    vec3 color;
    float intensity;
    vec3 dir; // other
    bool hasShadow;
    float bias;
    float normalBias;
    bool softShadow;
    bool hasLight;
};
struct DirectShadow{
    vec4 cascadeFar;
    mat4 cascadeVPs[4];
};
layout (std140) uniform Matrices{
    mat4 u_vpMat4;
    mat4 u_viewMat4;
};
layout (std140) uniform Lights{
    DirectLight u_directLight;
    DirectShadow u_directShadow;
};

const int TRANSPARENT_OPAQUE = 0;
const int TRANSPARENT_MASK = 1;
const int TRANSPARENT_BLEND = 2;

uniform int u_transparentMode;
uniform float u_alphaCutoff;
uniform vec4 u_color;
uniform sampler2DArray u_cascadeShadowMap;

in vec3 v_worldPos;
in vec3 v_worldNormal;
out vec4 fragColor;

float directLightShadow(){
    if(!u_directLight.hasLight || !u_directLight.hasShadow) return 0.0;

    // get shadow map index
    vec4 fragPosViewSpace = u_viewMat4 * vec4(v_worldPos, 1.0);
    float zValue = abs(fragPosViewSpace.z);
    int layer = -1;
    for(int j = 0; j < 4; j++){
        if(zValue < u_directShadow.cascadeFar[j]){
            layer = j;
            break;
        }
    }
    if(layer == -1) return 0.0; // for zValue too large

    // sample
    vec4 fragLightPos = u_directShadow.cascadeVPs[layer] * vec4(v_worldPos, 1.0);
    vec3 projectPos = fragLightPos.xyz / fragLightPos.w; // perpective divide [-1,1]
    projectPos = projectPos * 0.5 + 0.5; // map to uv [0,1]
    float curDepth = projectPos.z;

    vec3 N = normalize(v_worldNormal);
    vec3 L = normalize(-u_directLight.dir);
    float bias = max(u_directLight.normalBias * (1.0 - dot(N, L)), u_directLight.bias);
    float shadow = 0.0;
    if(!u_directLight.softShadow){
        float closestDepth = texture(u_cascadeShadowMap, vec3(projectPos.xy, layer)).r;
        shadow = (curDepth - bias > closestDepth) ? 1.0 : 0.0;
        // return closestDepth;
    }
    else{
        vec2 texelSize = 1.0 / vec2(textureSize(u_cascadeShadowMap, 0).xy);
        for(int x = -1; x <= 1; x++){
            for(int y = -1; y <= 1; y++){
                vec2 samplePos = projectPos.xy + vec2(x, y) * texelSize;
                float pcfDepth = texture(u_cascadeShadowMap, vec3(samplePos, layer)).r;
                shadow += (curDepth - bias > pcfDepth) ? 1.0 : 0.0;
            }
        }
        shadow /= 9.0;
    }

    return shadow;
}

void main(){
    float alpha = u_color.a;
    if(u_transparentMode == TRANSPARENT_OPAQUE){
        alpha = 1.0;
    }
    else if(u_transparentMode == TRANSPARENT_MASK){
        if(alpha < u_alphaCutoff){
            discard;
        }
        alpha = 1.0;
    }

    // shadow test
    vec3 color = u_color.rgb * (1.0 - directLightShadow());

    // final
    // fragColor = vec4(color, alpha) * 0.0 + vec4(vec3(directLightShadow()), 1.0);
    fragColor = vec4(color, alpha);
}