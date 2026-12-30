import { Component, computed, DestroyRef, effect, ElementRef, inject, viewChild } from '@angular/core';
import { Appearance } from '../core/appearance';

/* A mesma paisagem aparece no céu e no espelho do lago. Abaixo da linha
   d’água, as ondas desviam a amostra e alongam os reflexos no primeiro plano. */
const FRAGMENT = `precision highp float;
uniform vec2 r;
uniform float t,dark;
float hash(vec2 p) {
  vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float ridge(float x,float seed) {
  float h=0., a=.12;
  for(int j=0;j<7;j++){
    h+=a*(noise(vec2(x,seed))-.5);
    x=x*2.17+5.3;
    a*=.54;
  }
  return h;
}
vec3 landscape(vec2 p) {
  float x=p.x,y=p.y;
  vec3 night=mix(vec3(.34,.67,.63),vec3(.025,.068,.114),smoothstep(-.1,.58,y));
  vec3 day=mix(vec3(1.,.90,.73),vec3(.47,.75,.78),smoothstep(.08,.62,y));
  vec3 col=mix(day,night,dark);
  // Cortinas de luz, com filamentos mais finos na borda inferior.
  float drift=t*.055;
  float bend=.37+.115*sin(x*4.+drift)+.055*sin(8.*x-1.2+drift);
  float u=x+.18*y;
  float fil=noise(vec2(u*122.,drift))*.18+noise(vec2(u*19.,drift))*.35+.47;
  float h=y-bend-.034*noise(vec2(u*10.,drift));
  float glow=exp(-abs(h)*mix(24.,6.,smoothstep(-.02,.05,h)));
  col+=mix(vec3(.23,.21,.12),vec3(.04,.62,.40),dark)*fil*glow;
  vec2 grid=p*28.;
  float star=hash(floor(grid));
  col+=dark*step(.76,star)*smoothstep(.18,.5,y)*(.25+.5*star)
       *(1.-smoothstep(.0,.046,length(fract(grid)-vec2(star,hash(floor(grid)+2.)))));
  float disk=length(p-vec2(0.,.164));
  col=mix(col,vec3(1.,.83,.56),.57*exp(-disk*6.));
  col=mix(col,vec3(1.,.97,.84),1.-smoothstep(.087,.091,disk));
  // Os perfis se alternam de cada lado do vale, com névoa entre os planos.
  for(int i=0;i<5;i++){
    float k=float(i);
    float side=mod(k,2.)<.5?1.:-1.;
    float hill=.135-.052*k+side*x*.23+.18*abs(x)+ridge(x*(3.+k*.65),k+3.);
    float fog=exp(-max(hill-y,0.)*13.);
    vec3 rock=mix(vec3(.14,.33,.36),vec3(.025,.073,.089),k*.25);
    rock=mix(mix(vec3(.66,.77,.72),vec3(.13,.30,.31),k*.25),rock,dark);
    rock+=vec3(.29,.31,.27)*(1.-fog)*(1.-.19*k);
    rock+=vec3(.45,.31,.19)*exp(-abs(x)*5.)*(1.-.25*k);
    col=mix(col,rock,1.-smoothstep(hill,hill+.003,y));
  }
  return col;
}
void main(){
  vec2 uv=gl_FragCoord.xy/r;
  vec2 p=(uv-vec2(.74,.36))*r/r.y;
  float depth=max(-p.y,0.);
  vec2 wave=vec2(p.x*24.,p.y*310.);
  float a=noise(wave+vec2(t*.28,t*.62))-.5;
  float b=noise(wave*vec2(.48,.45)-vec2(t*.19,t*.5))-.5;
  vec2 sampleAt=vec2(p.x,abs(p.y))+vec2(a*.25,(a+b)*.46)*depth;
  vec3 col=landscape(sampleAt);
  if(p.y<0.){
    col=mix(col,vec3(.03,.15,.18),.18+depth*.75);
    col+=vec3(1.,.85,.57)*smoothstep(.18,.58,a+b)*exp(-abs(p.x)*12.)*.74;
  }
  vec3 bg=mix(vec3(.961,.957,.941),vec3(.071,.075,.078),dark);
  col=mix(bg,col,smoothstep(.22,.62,uv.x));
  gl_FragColor=vec4(col+(hash(gl_FragCoord.xy)-.5)*.024,1.);
}`;
const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

/** Teto de pixels desenhados: em tela grande a cena é ampliada, e a névoa esconde a diferença. */
const MAX_PIXELS = 1_000_000;
/** A cena anda devagar: 20 quadros por segundo bastam e poupam a GPU. */
const FRAME_MS = 1000 / 20;
/** O pedido de quadro sai um pouco antes, para o desenho não perder a atualização do monitor. */
const REFRESH_MS = 12;
/** Folga para o instante do monitor, que varia: 49,9 ms desde o último desenho já valem 50. */
const SLACK_MS = 2;
/** Instante do quadro fixo da aurora. */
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
  private timer: ReturnType<typeof setTimeout> | undefined;
  private last = -Infinity;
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
    inject(DestroyRef).onDestroy(() => this.cancel());
  }

  private cancel(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.timer);
  }

  private schedule(): void {
    this.cancel();
    // Tema, foco, tamanho ou volta à tela: desenha no primeiro quadro, sem esperar a cadência.
    this.last = -Infinity;
    this.frame = requestAnimationFrame((time) => this.draw(time));
  }

  private draw(time: number): void {
    const gl = this.gl;
    if (!gl || !this.visible) return;
    const running = this.state() === 'rodando';
    // Acima de 60 Hz o quadro chega antes da hora: espera o próximo.
    if (running && time - this.last < FRAME_MS - SLACK_MS) {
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
    // Dorme até perto do próximo desenho: pedir um quadro por atualização do monitor só para
    // descartá-lo acordava a interface três vezes mais do que desenha.
    if (running) this.timer = setTimeout(() => (this.frame = requestAnimationFrame((t) => this.draw(t))), FRAME_MS - REFRESH_MS);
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
