import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DocModuleArt } from '../../types/module.interface';

@Component({
  selector: 'docs-module-art',
  template: `
    <svg class="art" viewBox="0 0 240 132" aria-hidden="true" focusable="false">
      @switch (art()) {
        @case ('canvas') {
          <svg:rect class="panel" x="18" y="22" width="70" height="40" rx="8" />
          <svg:rect class="soft" x="26" y="30" width="30" height="5" rx="2.5" />
          <svg:rect class="soft" x="26" y="41" width="48" height="4" rx="2" />
          <svg:rect class="soft" x="26" y="50" width="38" height="4" rx="2" />
          <svg:rect class="panel accent" x="150" y="14" width="72" height="40" rx="8" />
          <svg:rect class="accent-soft" x="158" y="22" width="32" height="5" rx="2.5" />
          <svg:rect class="soft" x="158" y="33" width="50" height="4" rx="2" />
          <svg:path class="panel" d="M186 76 L210 96 L186 116 L162 96 Z" />
          <svg:path class="line" d="M88 42 C118 42 120 34 150 34" />
          <svg:path class="line accent" d="M88 42 C122 42 126 96 162 96" />
          <svg:path class="head accent" d="M156 92 L162 96 L156 100" />
          <svg:path class="head" d="M144 30 L150 34 L144 38" />
        }
        @case ('ports') {
          <svg:rect class="panel" x="30" y="44" width="70" height="44" rx="8" />
          <svg:circle class="port" cx="100" cy="56" r="4" />
          <svg:circle class="port accent-fill" cx="100" cy="76" r="4" />
          <svg:circle class="port" cx="30" cy="66" r="4" />
          <svg:circle class="port" cx="65" cy="44" r="4" />
          <svg:rect class="panel" x="160" y="18" width="56" height="34" rx="8" />
          <svg:rect class="panel accent" x="160" y="80" width="56" height="34" rx="8" />
          <svg:circle class="port" cx="160" cy="35" r="4" />
          <svg:circle class="port accent-fill" cx="160" cy="97" r="4" />
          <svg:path class="line" d="M104 56 H130 V35 H156" />
          <svg:path class="line accent" d="M104 76 H130 V97 H156" />
          <svg:path class="line dashed" d="M104 76 C124 76 128 60 150 52" />
        }
        @case ('routing') {
          <svg:rect class="panel" x="14" y="52" width="48" height="30" rx="7" />
          <svg:rect class="panel" x="178" y="52" width="48" height="30" rx="7" />
          <svg:rect class="soft-box" x="92" y="34" width="56" height="66" rx="8" />
          <svg:path class="line accent" d="M62 67 H78 V22 H162 V67 H178" />
          <svg:path class="head accent" d="M172 63 L178 67 L172 71" />
          <svg:path class="line" d="M38 108 H112 a8 8 0 0 1 16 0 H202" />
          <svg:path class="line" d="M120 116 V100" />
        }
        @case ('virtual') {
          @for (row of bands; track row) {
            @for (column of grid; track column) {
              <svg:rect [class]="row > 0 && row < 4 && column > 1 && column < 6 ? 'cell cell--on' : 'cell'" [attr.x]="14 + column * 28" [attr.y]="10 + row * 22" width="20" height="14" rx="3" />
            }
          }
          <svg:rect class="viewport" x="62" y="28" width="104" height="72" rx="8" />
        }
        @case ('editor') {
          <svg:rect class="panel" x="10" y="10" width="220" height="112" rx="10" />
          <svg:rect class="soft" x="20" y="18" width="200" height="10" rx="5" />
          <svg:rect class="soft-box" x="20" y="36" width="40" height="78" rx="6" />
          <svg:rect class="soft-box" x="180" y="36" width="40" height="78" rx="6" />
          <svg:rect class="panel accent" x="92" y="58" width="56" height="34" rx="6" />
          <svg:rect class="handle" x="89" y="55" width="6" height="6" rx="1.5" />
          <svg:rect class="handle" x="145" y="55" width="6" height="6" rx="1.5" />
          <svg:rect class="handle" x="89" y="89" width="6" height="6" rx="1.5" />
          <svg:rect class="handle" x="145" y="89" width="6" height="6" rx="1.5" />
          <svg:rect class="soft" x="186" y="44" width="28" height="4" rx="2" />
          <svg:rect class="soft" x="186" y="54" width="20" height="4" rx="2" />
          <svg:rect class="soft" x="26" y="44" width="28" height="4" rx="2" />
          <svg:rect class="soft" x="26" y="54" width="22" height="4" rx="2" />
        }
        @case ('palette') {
          <svg:rect class="panel" x="22" y="18" width="48" height="30" rx="4" />
          <svg:path class="panel accent" d="M120 14 L144 33 L120 52 L96 33 Z" />
          <svg:ellipse class="panel" cx="194" cy="33" rx="26" ry="16" />
          <svg:path class="panel" d="M24 80 a22 6 0 0 1 44 0 V108 a22 6 0 0 1 -44 0 Z" />
          <svg:path class="line" d="M24 80 a22 6 0 0 0 44 0" />
          <svg:path class="panel" d="M98 78 H142 V104 Q132 96 120 104 Q108 112 98 104 Z" />
          <svg:path class="panel" d="M178 78 H226 L216 108 H168 Z" />
        }
        @case ('swimlanes') {
          <svg:rect class="panel" x="10" y="14" width="220" height="104" rx="8" />
          <svg:path class="line-soft" d="M34 14 V118 M34 66 H230" />
          <svg:rect class="soft" x="18" y="24" width="8" height="32" rx="4" />
          <svg:rect class="soft" x="18" y="76" width="8" height="32" rx="4" />
          <svg:rect class="panel" x="48" y="28" width="48" height="24" rx="6" />
          <svg:rect class="panel accent" x="120" y="80" width="48" height="24" rx="6" />
          <svg:rect class="panel" x="180" y="28" width="40" height="24" rx="6" />
          <svg:path class="line" d="M96 40 H108 V92 H120" />
          <svg:path class="line accent" d="M168 92 H174 V40 H180" />
        }
        @case ('data') {
          @for (row of rows; track row) {
            <svg:rect [class]="row === 1 ? 'panel accent' : 'panel'" x="16" [attr.y]="18 + row * 26" width="78" height="20" rx="5" />
            <svg:rect class="soft" x="24" [attr.y]="25 + row * 26" width="34" height="5" rx="2.5" />
            <svg:path [class]="row === 1 ? 'line accent' : 'line dashed'" [attr.d]="'M94 ' + (28 + row * 26) + ' C122 ' + (28 + row * 26) + ' 128 ' + (28 + row * 22) + ' 156 ' + (28 + row * 22)" />
            <svg:rect [class]="row === 1 ? 'panel accent' : 'panel'" x="156" [attr.y]="16 + row * 22" width="68" height="24" rx="12" />
          }
        }
        @case ('layouts') {
          <svg:rect class="panel accent" x="96" y="10" width="48" height="22" rx="6" />
          <svg:path class="line" d="M120 32 V44 M48 44 H192 M48 44 V56 M120 44 V56 M192 44 V56" />
          <svg:rect class="panel" x="24" y="56" width="48" height="22" rx="6" />
          <svg:rect class="panel" x="96" y="56" width="48" height="22" rx="6" />
          <svg:rect class="panel" x="168" y="56" width="48" height="22" rx="6" />
          <svg:path class="line" d="M48 78 V90 M24 90 H72 M24 90 V100 M72 90 V100 M192 78 V100" />
          <svg:rect class="panel" x="6" y="100" width="36" height="20" rx="6" />
          <svg:rect class="panel" x="54" y="100" width="36" height="20" rx="6" />
          <svg:rect class="panel" x="174" y="100" width="36" height="20" rx="6" />
        }
        @case ('export') {
          <svg:path class="panel" d="M40 12 H100 L120 32 V120 H40 Z" />
          <svg:path class="line-soft" d="M100 12 V32 H120" />
          <svg:rect class="soft-box" x="52" y="44" width="56" height="40" rx="4" />
          <svg:rect class="panel accent" x="58" y="52" width="18" height="12" rx="3" />
          <svg:rect class="panel" x="84" y="66" width="18" height="12" rx="3" />
          <svg:path class="line accent" d="M76 58 H80 V72 H84" />
          <svg:rect class="chip accent-fill" x="140" y="26" width="64" height="22" rx="11" />
          <svg:rect class="chip-outline" x="140" y="56" width="64" height="22" rx="11" />
          <svg:rect class="chip-outline" x="140" y="86" width="64" height="22" rx="11" />
          <svg:text class="chip-text chip-text--on" x="172" y="41">SVG</svg:text>
          <svg:text class="chip-text" x="172" y="71">PNG</svg:text>
          <svg:text class="chip-text" x="172" y="101">Print</svg:text>
        }
        @case ('a11y') {
          <svg:rect class="focus" x="74" y="26" width="92" height="44" rx="11" />
          <svg:rect class="panel" x="80" y="32" width="80" height="32" rx="7" />
          <svg:rect class="soft" x="92" y="44" width="40" height="6" rx="3" />
          <svg:rect class="key" x="106" y="84" width="28" height="20" rx="5" />
          <svg:rect class="key" x="74" y="108" width="28" height="20" rx="5" />
          <svg:rect class="key" x="106" y="108" width="28" height="20" rx="5" />
          <svg:rect class="key" x="138" y="108" width="28" height="20" rx="5" />
          <svg:path class="line" d="M120 98 V90 M116 94 L120 90 L124 94 M84 118 H92 M88 114 L84 118 L88 122 M156 118 H148 M152 114 L156 118 L152 122 M120 114 V122 M116 118 L120 122 L124 118" />
        }
        @case ('bpmn') {
          <svg:circle class="panel" cx="26" cy="66" r="12" />
          <svg:path class="line" d="M38 66 H58" />
          <svg:rect class="panel accent" x="58" y="48" width="58" height="36" rx="9" />
          <svg:circle class="glyph" cx="68" cy="57" r="3" />
          <svg:path class="line" d="M116 66 H136" />
          <svg:path class="panel" d="M152 50 L168 66 L152 82 L136 66 Z" />
          <svg:path class="line" d="M146 60 L158 72 M158 60 L146 72" />
          <svg:path class="line" d="M168 66 H184 V36 H198 M168 66 H184 V96 H198" />
          <svg:circle class="panel end" cx="210" cy="36" r="11" />
          <svg:circle class="panel end" cx="210" cy="96" r="11" />
        }
        @case ('uml') {
          <svg:rect class="panel" x="80" y="8" width="80" height="58" rx="4" />
          <svg:path class="line-soft" d="M80 24 H160 M80 46 H160" />
          <svg:rect class="soft" x="100" y="13" width="40" height="6" rx="3" />
          <svg:rect class="soft" x="86" y="30" width="44" height="4" rx="2" />
          <svg:rect class="soft" x="86" y="38" width="30" height="4" rx="2" />
          <svg:rect class="soft" x="86" y="52" width="50" height="4" rx="2" />
          <svg:path class="panel" d="M120 66 L128 80 H112 Z" />
          <svg:path class="line" d="M120 80 V92 M52 92 H188 M52 92 V100 M188 92 V100" />
          <svg:rect class="panel accent" x="16" y="100" width="72" height="26" rx="4" />
          <svg:rect class="panel" x="152" y="100" width="72" height="26" rx="4" />
        }
        @case ('sequence') {
          @for (lane of lanes; track lane) {
            <svg:rect [class]="lane === 1 ? 'panel accent' : 'panel'" [attr.x]="22 + lane * 72" y="8" width="52" height="20" rx="5" />
            <svg:path class="line dashed" [attr.d]="'M' + (48 + lane * 72) + ' 28 V124'" />
          }
          <svg:rect class="activation" x="116" y="44" width="8" height="52" rx="2" />
          <svg:path class="line accent" d="M48 50 H114" />
          <svg:path class="head accent" d="M108 46 L114 50 L108 54" />
          <svg:path class="line" d="M124 66 H190" />
          <svg:path class="head" d="M184 62 L190 66 L184 70" />
          <svg:path class="line dashed" d="M190 86 H126" />
          <svg:path class="line dashed" d="M114 104 H50" />
        }
        @case ('activity') {
          <svg:circle class="dot" cx="20" cy="66" r="8" />
          <svg:path class="line" d="M28 66 H44" />
          <svg:rect class="panel" x="44" y="52" width="48" height="28" rx="12" />
          <svg:path class="line" d="M92 66 H106" />
          <svg:rect class="bar" x="106" y="24" width="6" height="84" rx="2" />
          <svg:path class="line" d="M112 40 H128 M112 92 H128" />
          <svg:rect class="panel accent" x="128" y="26" width="48" height="28" rx="12" />
          <svg:rect class="panel" x="128" y="78" width="48" height="28" rx="12" />
          <svg:path class="line" d="M176 40 H192 M176 92 H192" />
          <svg:rect class="bar" x="192" y="24" width="6" height="84" rx="2" />
          <svg:path class="line" d="M198 66 H210" />
          <svg:circle class="panel" cx="220" cy="66" r="9" />
          <svg:circle class="dot" cx="220" cy="66" r="5" />
        }
        @case ('er') {
          <svg:rect class="panel" x="14" y="22" width="80" height="88" rx="6" />
          <svg:rect class="head-fill" x="14" y="22" width="80" height="20" rx="6" />
          <svg:rect class="panel accent" x="146" y="22" width="80" height="88" rx="6" />
          <svg:rect class="head-fill accent-head" x="146" y="22" width="80" height="20" rx="6" />
          @for (row of rows; track row) {
            <svg:rect class="soft" x="22" [attr.y]="52 + row * 18" width="44" height="5" rx="2.5" />
            <svg:rect class="soft" x="154" [attr.y]="52 + row * 18" width="44" height="5" rx="2.5" />
          }
          <svg:path class="line accent" d="M94 54 H146" />
          <svg:path class="line accent" d="M100 50 V58 M104 50 V58" />
          <svg:path class="line accent" d="M146 48 L136 54 L146 60 M136 50 V58" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    .art {
      display: block;
      width: 100%;
      height: auto;
    }
    .panel {
      fill: var(--docs-panel);
      stroke: var(--docs-hairline-strong);
      stroke-width: 1.2;
    }
    .accent {
      stroke: var(--tx-primary-base);
    }
    .accent-fill {
      fill: var(--tx-primary-base);
      stroke: none;
    }
    .accent-soft {
      fill: color-mix(in srgb, var(--tx-primary-base) 30%, transparent);
    }
    .soft {
      fill: var(--docs-fill-strong);
    }
    .soft-box {
      fill: var(--docs-fill);
      stroke: var(--docs-hairline);
    }
    .line,
    .line-soft {
      fill: none;
      stroke: color-mix(in srgb, var(--tx-text-muted) 70%, transparent);
      stroke-width: 1.6;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .line-soft {
      stroke: var(--docs-hairline-strong);
      stroke-width: 1.2;
    }
    .line.accent {
      stroke: var(--tx-primary-base);
    }
    .dashed {
      stroke-dasharray: 4 4;
    }
    .head {
      fill: none;
      stroke: color-mix(in srgb, var(--tx-text-muted) 70%, transparent);
      stroke-width: 1.6;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .head.accent {
      stroke: var(--tx-primary-base);
    }
    .port {
      fill: var(--docs-panel);
      stroke: var(--tx-text-muted);
      stroke-width: 1.2;
    }
    .cell {
      fill: var(--docs-fill);
    }
    .cell--on {
      fill: color-mix(in srgb, var(--tx-primary-base) 26%, transparent);
    }
    .viewport {
      fill: none;
      stroke: var(--tx-primary-base);
      stroke-width: 1.6;
      stroke-dasharray: 5 4;
    }
    .handle {
      fill: var(--docs-panel);
      stroke: var(--tx-primary-base);
      stroke-width: 1.4;
    }
    .chip-outline {
      fill: none;
      stroke: var(--docs-hairline-strong);
    }
    .chip-text {
      fill: var(--tx-text-muted);
      font: 600 10px var(--tx-font-family);
      text-anchor: middle;
    }
    .chip-text--on {
      fill: var(--tx-primary-contrast);
    }
    .focus {
      fill: none;
      stroke: var(--tx-primary-base);
      stroke-width: 2;
      stroke-dasharray: 4 3;
    }
    .key {
      fill: var(--docs-panel);
      stroke: var(--docs-hairline-strong);
    }
    .glyph {
      fill: none;
      stroke: var(--tx-text-muted);
    }
    .end {
      stroke: var(--tx-text-muted);
      stroke-width: 3;
    }
    .activation {
      fill: color-mix(in srgb, var(--tx-primary-base) 22%, var(--docs-panel));
      stroke: var(--tx-primary-base);
    }
    .dot,
    .bar {
      fill: var(--tx-text-muted);
    }
    .head-fill {
      fill: var(--docs-fill-strong);
    }
    .accent-head {
      fill: color-mix(in srgb, var(--tx-primary-base) 18%, transparent);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocsModuleArt {
  readonly art = input.required<DocModuleArt>();
  readonly grid = [0, 1, 2, 3, 4, 5, 6, 7];
  readonly bands = [0, 1, 2, 3, 4];
  readonly rows = [0, 1, 2];
  readonly lanes = [0, 1, 2];
}
