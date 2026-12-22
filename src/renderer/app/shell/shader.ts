import { Component, computed, DestroyRef, effect, ElementRef, inject, viewChild } from '@angular/core';
import { Appearance } from '../core/appearance';

/* A capa: o logo virou lugar. Cinco pórticos (dois pilares e o lintel) em fila sobre água parada, um
   para cada etapa, e o sol que passa bem devagar por trás. A névoa separa um do outro pela distância:
   é ela que dá profundidade sem encher a tela. O canto do texto se dissolve na cor do canvas.
   Tudo é caixa, então o raio é resolvido na conta (sem marchar) e um quadro custa pouco. */
const FRAGMENT = `precision highp float;
uniform vec2 r;uniform float t,dark;
const float FAR=1e5;
vec3 L;
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float box(vec3 o,vec3 m,vec3 sg,vec3 c,vec3 s,out vec3 n){
vec3 k=abs(m)*s,q=m*(o-c),a=-q-k,b=-q+k;
float N=max(max(a.x,a.y),a.z),F=min(min(b.x,b.y),b.z);
if(N>F||F<0.||N<0.)return FAR;
n=-sg*step(a.yzx,a.xyz)*step(a.zxy,a.xyz);return N;}
float gates(vec3 o,vec3 d,out vec3 n){
float best=FAR;vec3 m=1./d,g=sign(d),w;n=vec3(0);
for(int i=0;i<5;i++){float z=9.+float(i)*6.6;
float a=box(o,m,g,vec3(0.,3.29,z),vec3(2.3,.41,.42),w);if(a<best){best=a;n=w;}
a=box(o,m,g,vec3(-1.28,1.28,z),vec3(.385,1.28,.42),w);if(a<best){best=a;n=w;}
a=box(o,m,g,vec3(1.28,1.28,z),vec3(.385,1.28,.42),w);if(a<best){best=a;n=w;}}
return best;}
float lit(vec3 p){vec3 n;return step(FAR*.5,gates(p,L,n));}
float air(vec3 d){float c=max(dot(d,L),0.);return .1+.13*exp(-abs(d.y)*7.)+.2*pow(c,7.)+.3*pow(c,45.);}
float sky(vec3 d){float c=dot(d,L);return air(d)+.6*smoothstep(.9972,.9976,c);}
float stone(vec3 o,vec3 d,float s,vec3 n){
vec3 p=o+d*s;float g=ns(p.xy*vec2(3.,9.)+p.z*5.)*.5+ns(p.zy*vec2(20.,30.)+p.x*9.)*.5;
float l=.022+.02*g+.03*max(n.y,0.)+max(dot(n,L),0.)*lit(p+n*.01)*(.5+.25*g);
return mix(l,air(d),1.-exp(-max(s-7.,0.)*.032));}
vec3 ramp(float v){
vec3 a=vec3(.071,.078,.082),b=vec3(.10,.235,.225),c=vec3(.42,.67,.61),e=vec3(.985,.945,.87);
vec3 k=mix(a,b,smoothstep(.02,.3,v));k=mix(k,c,smoothstep(.22,.68,v));k=mix(k,e,smoothstep(.55,1.,v));
vec3 A=vec3(.30,.44,.41),B=vec3(.72,.79,.755),C=vec3(.90,.905,.875),E=vec3(1.,.985,.94);
vec3 q=mix(A,B,smoothstep(.0,.2,v));q=mix(q,C,smoothstep(.12,.42,v));q=mix(q,E,smoothstep(.45,.95,v));
return dark>.5?k:q;}
float scene(vec3 o,vec3 d,out float far){
vec3 n,m;float s=gates(o,d,n),f=d.y<0.?-o.y/d.y:FAR;far=min(min(s,f),34.);
if(s<f)return stone(o,d,s,n);
if(f>FAR*.5)return sky(d);
vec3 p=o+d*f;
vec2 w=p.xz*vec2(.7,2.2);float e=1./(1.+f*.06);
float a=ns(w+vec2(t*.25,t*.35))+.5*ns(w*2.3-vec2(t*.3,-t*.5))-.75;
float b=ns(w.yx+vec2(t*.2,7.))-.5;
vec3 q=reflect(d,normalize(vec3(b*.05*e,1.,a*.11*e)));
float k=gates(p,q,m);
float R=k<FAR*.5?stone(p,q,k,m):sky(q);
return mix(R*(.3+.7*pow(1.-abs(d.y),4.)),air(d),1.-exp(-max(f-9.,0.)*.022));}
vec3 ray(vec2 c){return normalize(vec3((c.x-r.x)/r.y+1.13,c.y/r.y-.36,.9));}
void main(){
vec2 c=gl_FragCoord.xy;
float az=.52-.3*cos(t*.02);
L=normalize(vec3(az,.08+.14*az,1.));
vec3 o=vec3(-9.4,1.1,0.),d=ray(c);
float far,x,v=(scene(o,ray(c+vec2(-.33,.12)),far)+scene(o,ray(c+vec2(.04,-.35)),x)+scene(o,ray(c+vec2(.3,.27)),x))/3.;
float j=h1(c),sh=0.;
for(int i=0;i<8;i++)sh+=lit(o+d*far*(float(i)+j)/8.);
v+=(sh/8.-.6)*pow(max(dot(d,L),0.),10.)*.2*(far/34.);
vec3 col=ramp(clamp(v,0.,1.));
vec3 bg=dark>.5?vec3(.071,.075,.078):vec3(.961,.957,.941);
col=mix(bg,col,smoothstep(.1,.95,length(c/r*vec2(1.15,1.))));
gl_FragColor=vec4(col+(h1(c*1.7)-.5)*.014,1.);}`;
const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

/** Teto de pixels desenhados: em tela grande a cena é ampliada, e a névoa esconde a diferença. */
const MAX_PIXELS = 1_000_000;
/** A cena anda devagar: 20 quadros por segundo bastam e poupam a GPU. */
const FRAME_MS = 1000 / 20;
/** Instante do quadro fixo: o sol encostado no pórtico mais distante. */
const STILL_AT = 8;

type Gl = {
  gl: WebGLRenderingContext;
  uniform: (name: string) => WebGLUniformLocation | null;
};

/**
 * Fundo animado do hero. Anima só com a janela em foco, visível na tela e sem
 * prefers-reduced-motion; parado, mostra um quadro fixo. `data-state` diz qual (o smoke confere).
 */
@Component({
  selector: 'app-shader',
  host: { 'data-testid': 'shader', '[attr.data-state]': 'state()', 'aria-hidden': 'true' },
  template: `<canvas #canvas></canvas>`,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      overflow: hidden;
      background: var(--canvas);
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
})
export class Shader {
  private readonly look = inject(Appearance);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private visible = true;
  private frame = 0;
  private last = 0;
  private gl: Gl | null = null;

  protected readonly state = computed(() =>
    this.look.reducedMotion() ? 'parado' : this.look.focused() ? 'rodando' : 'pausado',
  );

  constructor() {
    effect((onCleanup) => {
      this.gl ??= setup(this.canvas().nativeElement);
      const onScreen = new IntersectionObserver(([entry]) => {
        this.visible = entry?.isIntersecting ?? true;
        this.schedule();
      });
      const resized = new ResizeObserver(() => this.schedule());
      onScreen.observe(this.host);
      resized.observe(this.host);
      onCleanup(() => {
        onScreen.disconnect();
        resized.disconnect();
      });
    });
    // Tema, foco ou movimento mudaram: desenha de novo (um quadro, se parado).
    effect(() => {
      this.state();
      this.look.dark();
      this.schedule();
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  private schedule(): void {
    cancelAnimationFrame(this.frame);
    this.last = 0;
    this.frame = requestAnimationFrame((time) => this.draw(time));
  }

  private draw(time: number): void {
    const gl = this.gl;
    if (!gl || !this.visible) return;
    const running = this.state() === 'rodando';
    if (running && time - this.last < FRAME_MS) {
      this.frame = requestAnimationFrame((t) => this.draw(t));
      return;
    }
    this.last = time;
    const { gl: ctx, uniform } = gl;
    const { width, height } = this.fit();
    ctx.viewport(0, 0, width, height);
    ctx.uniform2f(uniform('r'), width, height);
    ctx.uniform1f(uniform('t'), this.state() === 'parado' ? STILL_AT : time / 1000);
    ctx.uniform1f(uniform('dark'), this.look.dark() ? 1 : 0);
    ctx.drawArrays(ctx.TRIANGLES, 0, 3);
    if (running) this.frame = requestAnimationFrame((t) => this.draw(t));
  }

  private fit(): { width: number; height: number } {
    const canvas = this.canvas().nativeElement;
    const { clientWidth, clientHeight } = this.host;
    const scale = Math.min(devicePixelRatio, Math.sqrt(MAX_PIXELS / Math.max(1, clientWidth * clientHeight)));
    const width = Math.max(1, Math.round(clientWidth * scale));
    const height = Math.max(1, Math.round(clientHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return { width, height };
  }
}

function setup(canvas: HTMLCanvasElement): Gl | null {
  const gl = canvas.getContext('webgl', { antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const cache = new Map<string, WebGLUniformLocation | null>();
  const uniform = (name: string) => {
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
    return cache.get(name) ?? null;
  };
  return { gl, uniform };
}
