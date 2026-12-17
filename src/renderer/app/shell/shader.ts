import { Component, computed, DestroyRef, effect, ElementRef, inject, input, viewChild } from '@angular/core';
import { Appearance } from '../core/appearance';

/** Da mais vazia para a mais cheia. O espaço é o fundo: célula sem nada. */
const GLYPHS = ' .·:-=+*%#@';

/* Campo em ASCII: o fbm com domain warp, medido no centro de cada célula, escolhe o caractere
   pela densidade. Por cima dele passam ondas de som que saem do canto de cima à direita, como a
   gravação que o app faz, e algumas células "decodificam": sobem de caractere e apagam aos poucos.
   O canto de baixo à esquerda (onde fica o texto) esvazia. O atlas usa a JetBrains Mono. */
const FRAGMENT = `precision mediump float;
uniform vec2 r,cell;uniform float t,s,n,op;uniform vec3 ink;uniform sampler2D atlas;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,w=.5;for(int k=0;k<4;k++){v+=w*ns(p);p=p*2.03+vec2(1.7,9.2);w*=.5;}return v;}
void main(){
vec2 id=floor(gl_FragCoord.xy/cell);vec2 c=(id+.5)*cell;
vec2 p=c/r.y*s;
vec2 q=vec2(fbm(p+vec2(0.,t*.12)),fbm(p+vec2(5.2,1.3)-t*.09));
float f=fbm(p+2.6*q+vec2(t*.05,0.));
vec2 uv=c/r;float asp=r.x/r.y;
float d=(uv.x-.64)*asp-(1.-uv.y)*.6;
float beam=exp(-d*d*5.)*(.55+.5*fbm(vec2(d*4.,t*.2)));
float v=smoothstep(.42,.94,f)*.7+beam*.42;
vec2 o=vec2((uv.x-1.08)*asp,uv.y-1.12);float dist=length(o);
float wob=fbm(vec2(atan(o.y,o.x)*4.,t*.25))*.06;
float ring=pow(max(0.,sin((dist+wob)*30.-t*1.8)),18.)*exp(-dist*1.4);
v+=ring*(.18+.45*f);
float slot=floor(t*2.);float life=fract(t*2.);
float spark=step(.994,h(id+slot*.37))*(1.-life);
v+=spark*.55;
v*=smoothstep(.15,.8,uv.x*.8+uv.y*.7);
v+=(h(id+floor(t*4.))-.5)*.05;
v=clamp(v,0.,.999);
vec2 inside=fract(gl_FragCoord.xy/cell);
float a=texture2D(atlas,vec2((floor(v*n)+inside.x)/n,1.-inside.y)).a*op*(.3+.7*v);
gl_FragColor=vec4(ink*a,a);}`;
const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

/** Tinta dos caracteres por tema: o `--accent-ink` do DESIGN.md, e quanto ele aparece. */
const INK = {
  dark: { color: [134, 214, 198], opacity: 0.42 },
  light: { color: [21, 82, 71], opacity: 0.4 },
};

/** Célula em px CSS: a proporção de um caractere mono de 12px. */
const CELL = { width: 8, height: 15, font: 12 };
/** ASCII anda em degraus: ~15 quadros por segundo fazem parte do estilo e poupam a GPU. */
const FRAME_MS = 1000 / 15;

type Gl = {
  gl: WebGLRenderingContext;
  uniform: (name: string) => WebGLUniformLocation | null;
  texture: WebGLTexture | null;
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
  /** Zoom do ruído: maior, mais miúdo. */
  readonly scale = input(1.6);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private visible = true;
  private frame = 0;
  private last = 0;
  /** Célula (px de tela) e fonte com que o atlas foi desenhado; vazio pede um atlas novo. */
  private atlasFor = '';
  private fontsReady = false;
  private gl: Gl | null = null;

  protected readonly state = computed(() =>
    this.look.reducedMotion() ? 'parado' : this.look.focused() ? 'rodando' : 'pausado',
  );

  constructor() {
    effect((onCleanup) => {
      const canvas = this.canvas().nativeElement;
      this.gl ??= setup(canvas);
      const observer = new IntersectionObserver(([entry]) => {
        this.visible = entry?.isIntersecting ?? true;
        this.schedule();
      });
      observer.observe(canvas);
      onCleanup(() => observer.disconnect());
    });
    // Tema, foco ou movimento mudaram: desenha de novo (um quadro, se parado).
    effect(() => {
      this.state();
      this.look.dark();
      this.schedule();
    });
    // O atlas precisa da JetBrains Mono carregada; antes dela sairia na fonte de reserva.
    void document.fonts.load(`${CELL.font}px "JetBrains Mono"`).finally(() => {
      this.fontsReady = true;
      this.atlasFor = '';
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
    const canvas = this.canvas().nativeElement;
    const dpr = devicePixelRatio;
    const width = (canvas.clientWidth * dpr) | 0;
    const height = (canvas.clientHeight * dpr) | 0;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const cell = [Math.round(CELL.width * dpr), Math.round(CELL.height * dpr)] as const;
    const key = `${cell[0]}x${cell[1]}:${this.fontsReady}`;
    if (this.atlasFor !== key) {
      drawAtlas(gl, cell[0], cell[1], Math.round(CELL.font * dpr));
      this.atlasFor = key;
    }
    const ink = INK[this.look.dark() ? 'dark' : 'light'];
    const { gl: ctx, uniform } = gl;
    ctx.viewport(0, 0, width, height);
    ctx.clearColor(0, 0, 0, 0);
    ctx.clear(ctx.COLOR_BUFFER_BIT);
    ctx.uniform2f(uniform('r'), width, height);
    ctx.uniform2f(uniform('cell'), cell[0], cell[1]);
    // Parado, o quadro fixo é o do instante 20 s: o do zero ainda não tem o warp formado.
    ctx.uniform1f(uniform('t'), this.state() === 'parado' ? 20 : time / 1000);
    ctx.uniform1f(uniform('s'), this.scale());
    ctx.uniform1f(uniform('n'), GLYPHS.length);
    ctx.uniform1f(uniform('op'), ink.opacity);
    const [r, g, b] = ink.color as [number, number, number];
    ctx.uniform3f(uniform('ink'), r / 255, g / 255, b / 255);
    ctx.uniform1i(uniform('atlas'), 0);
    ctx.drawArrays(ctx.TRIANGLES, 0, 3);
    if (running) this.frame = requestAnimationFrame((t) => this.draw(t));
  }
}

/** Uma faixa com os caracteres de GLYPHS, um por célula, em branco sobre transparente. */
function drawAtlas({ gl, texture }: Gl, width: number, height: number, font: number): void {
  const atlas = document.createElement('canvas');
  atlas.width = width * GLYPHS.length;
  atlas.height = height;
  const ctx = atlas.getContext('2d');
  if (!ctx) return;
  ctx.font = `500 ${font}px "JetBrains Mono", monospace`;
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [...GLYPHS].forEach((glyph, i) => ctx.fillText(glyph, (i + 0.5) * width, height / 2));
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  // Sem mipmap e com CLAMP: o WebGL 1 aceita textura de lado que não é potência de 2.
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

function setup(canvas: HTMLCanvasElement): Gl | null {
  const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: true });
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
  return { gl, uniform, texture: gl.createTexture() };
}
