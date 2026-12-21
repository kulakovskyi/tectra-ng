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
            <svg:rect [class]="row === 1 ? 'panel accent' : 'panel'" x="16" [attr.y]="24 + row * 32" width="80" height="22" rx="5" />
            <svg:rect class="soft" x="24" [attr.y]="32 + row * 32" width="38" height="5" rx="2.5" />
            <svg:path [class]="row === 1 ? 'line accent' : 'line dashed'" [attr.d]="'M96 ' + (35 + row * 32) + ' H152'" />
            <svg:rect [class]="row === 1 ? 'panel accent' : 'panel'" x="152" [attr.y]="24 + row * 32" width="72" height="22" rx="11" />
            <svg:rect class="soft" x="164" [attr.y]="32 + row * 32" width="34" height="5" rx="2.5" />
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
        @case ('chart-line') {
          <svg:path class="line-soft" d="M20 112 H226 M20 84 H226 M20 56 H226 M20 28 H226" />
          <svg:path class="area-fill" d="M20 96 C44 92 56 70 80 72 C104 74 116 48 140 46 C164 44 176 60 200 38 L226 30 V112 H20 Z" />
          <svg:path class="line accent thick" d="M20 96 C44 92 56 70 80 72 C104 74 116 48 140 46 C164 44 176 60 200 38 L226 30" />
          <svg:path class="line thick" d="M20 104 C44 100 60 92 80 94 C104 96 120 80 140 82 C164 84 180 72 200 70 L226 64" />
          @for (bar of bars; track bar) {
            <svg:rect class="soft" [attr.x]="26 + bar * 34" [attr.y]="112 - 10 - bar * 3" width="14" [attr.height]="10 + bar * 3" rx="3" />
          }
        }
        @case ('chart-pie') {
          <svg:circle class="ring-track" cx="72" cy="66" r="38" />
          <svg:circle class="ring accent-ring" cx="72" cy="66" r="38" stroke-dasharray="120 239" transform="rotate(-90 72 66)" />
          <svg:circle class="ring ring-2" cx="72" cy="66" r="38" stroke-dasharray="64 239" stroke-dashoffset="-124" transform="rotate(-90 72 66)" />
          <svg:circle class="ring ring-3" cx="72" cy="66" r="38" stroke-dasharray="40 239" stroke-dashoffset="-192" transform="rotate(-90 72 66)" />
          <svg:path class="ring-track" d="M140 96 A40 40 0 0 1 220 96" />
          <svg:path class="ring accent-ring" d="M140 96 A40 40 0 0 1 204 64" />
          <svg:rect class="soft" x="150" y="104" width="60" height="6" rx="3" />
        }
        @case ('chart-candles') {
          <svg:path class="line-soft" d="M16 104 H228 M16 70 H228 M16 36 H228" />
          @for (candle of candles; track candle.x) {
            <svg:path [class]="candle.up ? 'wick up' : 'wick'" [attr.d]="'M' + candle.x + ' ' + candle.high + ' V' + candle.low" />
            <svg:rect [class]="candle.up ? 'body up' : 'body'" [attr.x]="candle.x - 6" [attr.y]="candle.top" width="12" [attr.height]="candle.height" rx="2" />
            <svg:rect class="soft" [attr.x]="candle.x - 6" [attr.y]="126 - candle.volume" width="12" [attr.height]="candle.volume" rx="1.5" />
          }
        }
        @case ('chart-heatmap') {
          @for (row of bands; track row) {
            @for (column of grid; track column) {
              <svg:rect class="heat" [attr.opacity]="heat(row, column)" [attr.x]="14 + column * 27" [attr.y]="10 + row * 23" width="23" height="19" rx="4" />
            }
          }
        }
        @case ('chart-sankey') {
          <svg:rect class="bar-node" x="16" y="16" width="10" height="100" rx="3" />
          <svg:rect class="bar-node" x="114" y="12" width="10" height="56" rx="3" />
          <svg:rect class="bar-node" x="114" y="76" width="10" height="44" rx="3" />
          <svg:rect class="bar-node" x="214" y="12" width="10" height="34" rx="3" />
          <svg:rect class="bar-node" x="214" y="54" width="10" height="30" rx="3" />
          <svg:rect class="bar-node" x="214" y="92" width="10" height="28" rx="3" />
          <svg:path class="flow accent-flow" d="M26 16 C70 16 70 12 114 12 V68 C70 68 70 72 26 72 Z" />
          <svg:path class="flow" d="M26 72 C70 72 70 76 114 76 V120 C70 120 70 116 26 116 Z" />
          <svg:path class="flow accent-flow" d="M124 12 C168 12 168 12 214 12 V46 C168 46 168 46 124 46 Z" />
          <svg:path class="flow" d="M124 46 C168 46 168 54 214 54 V76 C168 76 168 68 124 68 Z" />
          <svg:path class="flow" d="M124 76 C168 76 168 76 214 84 V120 C168 120 168 120 124 120 Z" />
        }
        @case ('chart-axes') {
          <svg:path class="line" d="M40 14 V108 H226" />
          @for (tick of bands; track tick) {
            <svg:path class="line-soft" [attr.d]="'M40 ' + (108 - tick * 22) + ' H226'" />
            <svg:rect class="soft" x="12" [attr.y]="105 - tick * 22" width="20" height="5" rx="2.5" />
            <svg:rect class="soft" [attr.x]="56 + tick * 38" y="116" width="22" height="5" rx="2.5" />
          }
          <svg:path class="line accent thick" d="M40 96 L78 80 L116 86 L154 56 L192 48 L226 30" />
        }
        @case ('chart-legend') {
          <svg:path class="line-soft" d="M16 112 H160 M16 80 H160 M16 48 H160" />
          <svg:path class="line accent thick" d="M16 100 L52 84 L88 90 L124 60 L160 52" />
          <svg:path class="line thick" d="M16 108 L52 100 L88 96 L124 86 L160 80" />
          <svg:path class="line-soft dashed" d="M124 20 V116" />
          <svg:circle class="dot-accent" cx="124" cy="60" r="4" />
          <svg:rect class="panel" x="134" y="18" width="70" height="40" rx="7" />
          <svg:rect class="soft" x="142" y="26" width="32" height="5" rx="2.5" />
          <svg:circle class="dot-accent" cx="146" cy="42" r="3" />
          <svg:rect class="soft" x="154" y="40" width="40" height="4" rx="2" />
          <svg:circle class="dot-accent" cx="176" cy="82" r="4" />
          <svg:rect class="soft" x="184" y="80" width="40" height="4" rx="2" />
          <svg:circle class="dot" cx="176" cy="100" r="4" />
          <svg:rect class="soft" x="184" y="98" width="32" height="4" rx="2" />
        }
        @case ('chart-annotations') {
          <svg:rect class="band" x="80" y="12" width="44" height="104" />
          <svg:path class="line-soft" d="M16 116 H228" />
          <svg:path class="goal" d="M16 52 H228" />
          <svg:path class="line accent thick" d="M16 100 C40 96 56 88 80 80 C104 72 112 50 124 46 C150 40 170 64 190 40 L228 26" />
          <svg:path class="marker-line" d="M170 14 V116" />
          <svg:circle class="dot-accent" cx="228" cy="26" r="4.5" />
          <svg:rect class="tag" x="84" y="16" width="36" height="10" rx="5" />
          <svg:rect class="tag tag--warn" x="174" y="16" width="36" height="10" rx="5" />
        }
        @case ('chart-zoom') {
          <svg:rect class="panel" x="10" y="8" width="220" height="80" rx="8" />
          <svg:path class="line accent thick" d="M18 70 C40 64 54 40 76 44 C100 48 112 24 136 28 C160 32 176 54 200 40 L222 30" />
          <svg:rect class="panel" x="10" y="96" width="220" height="28" rx="6" />
          <svg:path class="line" d="M14 118 L40 114 L66 116 L92 106 L118 110 L144 102 L170 108 L196 100 L226 104" />
          <svg:rect class="window" x="96" y="96" width="70" height="28" rx="4" />
          <svg:rect class="handle" x="93" y="104" width="6" height="12" rx="2" />
          <svg:rect class="handle" x="163" y="104" width="6" height="12" rx="2" />
        }
        @case ('chart-tokens') {
          <svg:rect class="panel" x="12" y="14" width="102" height="104" rx="10" />
          <svg:rect class="panel dark-panel" x="126" y="14" width="102" height="104" rx="10" />
          @for (bar of four; track bar) {
            <svg:rect class="accent-fill" [attr.x]="26 + bar * 20" [attr.y]="102 - 18 - bar * 14" width="12" [attr.height]="18 + bar * 14" rx="3" />
            <svg:rect class="accent-fill bright" [attr.x]="140 + bar * 20" [attr.y]="102 - 18 - bar * 14" width="12" [attr.height]="18 + bar * 14" rx="3" />
          }
        }
        @case ('chart-live') {
          <svg:path class="line-soft" d="M16 110 H226 M16 76 H226 M16 42 H226" />
          <svg:path class="line thick faded" d="M16 96 L40 90 L64 98 L88 80 L112 84 L136 66 L160 72" />
          <svg:path class="line accent thick" d="M160 72 L184 58 L208 64 L226 44" />
          <svg:circle class="pulse" cx="226" cy="44" r="9" />
          <svg:circle class="dot-accent" cx="226" cy="44" r="4" />
        }
        @case ('editor-toolbar') {
          <svg:rect class="panel" x="10" y="14" width="220" height="104" rx="10" />
          <svg:rect class="soft-box" x="18" y="22" width="204" height="22" rx="6" />
          @for (tool of tools; track tool) {
            <svg:rect [class]="tool === 1 ? 'tool tool--on' : 'tool'" [attr.x]="24 + tool * 24" y="27" width="16" height="12" rx="3" />
          }
          <svg:rect class="soft" x="22" y="56" width="120" height="7" rx="3.5" />
          <svg:rect class="soft" x="22" y="72" width="180" height="5" rx="2.5" />
          <svg:rect class="soft" x="22" y="84" width="160" height="5" rx="2.5" />
          <svg:rect class="soft" x="22" y="96" width="172" height="5" rx="2.5" />
        }
        @case ('editor-slash') {
          <svg:rect class="soft" x="16" y="20" width="150" height="5" rx="2.5" />
          <svg:rect class="soft" x="16" y="32" width="120" height="5" rx="2.5" />
          <svg:path class="line accent" d="M18 46 V58" />
          <svg:text class="slash" x="22" y="56">/</svg:text>
          <svg:rect class="panel" x="30" y="62" width="120" height="62" rx="8" />
          <svg:rect class="accent-soft" x="36" y="68" width="108" height="14" rx="4" />
          <svg:rect class="soft" x="56" y="72" width="54" height="5" rx="2.5" />
          <svg:rect class="soft" x="56" y="91" width="64" height="5" rx="2.5" />
          <svg:rect class="soft" x="56" y="108" width="44" height="5" rx="2.5" />
          <svg:rect class="soft" x="42" y="70" width="8" height="9" rx="2" />
          <svg:rect class="soft" x="42" y="89" width="8" height="9" rx="2" />
          <svg:rect class="soft" x="42" y="106" width="8" height="9" rx="2" />
          <svg:rect class="panel" x="160" y="16" width="70" height="22" rx="6" />
          <svg:rect class="tool tool--on" x="166" y="21" width="14" height="12" rx="3" />
          <svg:rect class="tool" x="184" y="21" width="14" height="12" rx="3" />
          <svg:rect class="tool" x="202" y="21" width="22" height="12" rx="3" />
        }
        @case ('editor-blocks') {
          <svg:rect class="panel" x="12" y="12" width="128" height="62" rx="6" />
          <svg:path class="line-soft" d="M12 32 H140 M12 53 H140 M54 12 V74 M96 12 V74" />
          <svg:rect class="head-fill" x="12" y="12" width="128" height="20" rx="6" />
          <svg:rect class="callout" x="12" y="84" width="128" height="34" rx="7" />
          <svg:rect class="callout-bar" x="12" y="84" width="4" height="34" rx="2" />
          <svg:rect class="soft" x="24" y="96" width="90" height="5" rx="2.5" />
          <svg:rect class="panel" x="152" y="12" width="76" height="62" rx="6" />
          <svg:path class="mountain" d="M160 66 L182 40 L196 54 L206 44 L222 66 Z" />
          <svg:circle class="dot-accent" cx="208" cy="26" r="6" />
          <svg:rect class="soft-box" x="152" y="84" width="76" height="34" rx="6" />
          <svg:rect class="soft" x="160" y="94" width="40" height="4" rx="2" />
          <svg:rect class="soft" x="166" y="104" width="50" height="4" rx="2" />
        }
        @case ('editor-mentions') {
          <svg:rect class="soft" x="16" y="22" width="60" height="6" rx="3" />
          <svg:rect class="chip-on" x="80" y="17" width="64" height="16" rx="8" />
          <svg:rect class="soft" x="148" y="22" width="60" height="6" rx="3" />
          <svg:rect class="panel" x="80" y="40" width="138" height="78" rx="8" />
          @for (row of rows; track row) {
            <svg:rect [class]="row === 0 ? 'accent-soft' : 'transparent'" x="86" [attr.y]="46 + row * 23" width="126" height="20" rx="5" />
            <svg:circle class="soft-dot" cx="98" [attr.cy]="56 + row * 23" r="7" />
            <svg:rect class="soft" x="112" [attr.y]="51 + row * 23" width="60" height="5" rx="2.5" />
            <svg:rect class="soft" x="112" [attr.y]="59 + row * 23" width="36" height="3.5" rx="1.75" />
          }
          <svg:circle class="emoji" cx="34" cy="70" r="14" />
          <svg:path class="line" d="M27 74 Q34 81 41 74" />
          <svg:circle class="dot" cx="29" cy="66" r="2" />
          <svg:circle class="dot" cx="39" cy="66" r="2" />
        }
        @case ('editor-forms') {
          <svg:rect class="soft" x="16" y="14" width="40" height="5" rx="2.5" />
          <svg:rect class="panel" x="16" y="24" width="208" height="24" rx="6" />
          <svg:rect class="soft" x="16" y="58" width="60" height="5" rx="2.5" />
          <svg:rect class="panel invalid" x="16" y="68" width="208" height="40" rx="6" />
          <svg:rect class="soft" x="24" y="76" width="120" height="5" rx="2.5" />
          <svg:rect class="invalid-text" x="16" y="114" width="70" height="5" rx="2.5" />
          <svg:rect class="soft" x="196" y="114" width="28" height="5" rx="2.5" />
        }
        @case ('editor-formats') {
          <svg:rect class="panel" x="12" y="16" width="88" height="100" rx="8" />
          <svg:rect class="panel" x="140" y="16" width="88" height="100" rx="8" />
          <svg:text class="code-text" x="20" y="38">&lt;h2&gt;</svg:text>
          <svg:text class="code-text" x="20" y="56">&lt;strong&gt;</svg:text>
          <svg:text class="code-text" x="20" y="74">&lt;ul&gt;&lt;li&gt;</svg:text>
          <svg:text class="code-text accent-text" x="148" y="38">ql-size</svg:text>
          <svg:text class="code-text accent-text" x="148" y="56">data-list</svg:text>
          <svg:text class="code-text accent-text" x="148" y="74">ql-align</svg:text>
          <svg:path class="line accent" d="M108 58 H132 M126 52 L132 58 L126 64" />
          <svg:path class="line" d="M132 76 H108 M114 70 L108 76 L114 82" />
        }
        @case ('editor-content') {
          <svg:rect class="panel" x="10" y="12" width="220" height="108" rx="10" />
          <svg:rect class="soft heading" x="24" y="26" width="110" height="10" rx="5" />
          <svg:rect class="soft" x="24" y="46" width="190" height="5" rx="2.5" />
          <svg:rect class="soft" x="24" y="57" width="170" height="5" rx="2.5" />
          <svg:rect class="callout" x="24" y="72" width="190" height="20" rx="5" />
          <svg:rect class="callout-bar" x="24" y="72" width="3" height="20" rx="1.5" />
          <svg:rect class="soft" x="24" y="102" width="130" height="5" rx="2.5" />
          <svg:rect class="lock" x="196" y="22" width="22" height="18" rx="4" />
        }
        @case ('editor-ai') {
          <svg:rect class="soft" x="16" y="74" width="40" height="6" rx="3" />
          <svg:rect class="selection" x="58" y="70" width="110" height="14" rx="3" />
          <svg:rect class="soft" x="62" y="74" width="100" height="6" rx="3" />
          <svg:rect class="soft" x="172" y="74" width="50" height="6" rx="3" />
          <svg:rect class="panel" x="58" y="14" width="150" height="46" rx="8" />
          <svg:path class="spark" d="M74 26 L77 33 L84 36 L77 39 L74 46 L71 39 L64 36 L71 33 Z" />
          <svg:rect class="accent-soft" x="92" y="24" width="104" height="10" rx="4" />
          <svg:rect class="soft" x="92" y="40" width="80" height="6" rx="3" />
          <svg:rect class="soft" x="16" y="96" width="150" height="6" rx="3" />
          <svg:rect class="tool tool--on" x="16" y="110" width="40" height="12" rx="4" />
          <svg:rect class="tool" x="62" y="110" width="40" height="12" rx="4" />
        }
        @case ('code-editing') {
          <svg:rect class="panel" x="10" y="12" width="220" height="108" rx="10" />
          @for (row of lines; track row) {
            <svg:rect class="soft" x="18" [attr.y]="24 + row * 14" width="10" height="5" rx="2.5" />
          }
          <svg:path class="line-soft" d="M36 18 V114 M52 38 V100" />
          <svg:rect class="kw" x="44" y="24" width="28" height="5" rx="2.5" />
          <svg:rect class="ty" x="76" y="24" width="40" height="5" rx="2.5" />
          <svg:rect class="soft" x="58" y="38" width="44" height="5" rx="2.5" />
          <svg:rect class="st" x="106" y="38" width="50" height="5" rx="2.5" />
          <svg:rect class="kw" x="58" y="52" width="22" height="5" rx="2.5" />
          <svg:rect class="soft" x="84" y="52" width="60" height="5" rx="2.5" />
          <svg:rect class="selection" x="56" y="64" width="110" height="11" rx="2" />
          <svg:rect class="soft" x="58" y="67" width="72" height="5" rx="2.5" />
          <svg:rect class="cursor" x="134" y="64" width="2" height="12" />
          <svg:rect class="soft" x="58" y="80" width="40" height="5" rx="2.5" />
          <svg:rect class="soft" x="44" y="94" width="12" height="5" rx="2.5" />
        }
        @case ('code-languages') {
          @for (tab of langs; track tab.label; let index = $index) {
            <svg:rect [class]="index === 2 ? 'panel accent' : 'panel'" [attr.x]="12 + index * 55" y="14" width="50" height="20" rx="6" />
            <svg:text [class]="index === 2 ? 'code-text accent-text tab-text' : 'code-text tab-text'" [attr.x]="37 + index * 55" y="27">{{ tab.label }}</svg:text>
          }
          <svg:rect class="panel" x="12" y="40" width="215" height="80" rx="8" />
          <svg:rect class="kw" x="24" y="52" width="40" height="5" rx="2.5" />
          <svg:rect class="ty" x="68" y="52" width="46" height="5" rx="2.5" />
          <svg:rect class="soft" x="36" y="66" width="60" height="5" rx="2.5" />
          <svg:rect class="st" x="100" y="66" width="70" height="5" rx="2.5" />
          <svg:rect class="cm" x="36" y="80" width="110" height="5" rx="2.5" />
          <svg:rect class="kw" x="36" y="94" width="30" height="5" rx="2.5" />
          <svg:rect class="soft" x="70" y="94" width="50" height="5" rx="2.5" />
        }
        @case ('code-search') {
          <svg:rect class="panel" x="10" y="12" width="220" height="108" rx="10" />
          <svg:rect class="panel accent" x="118" y="20" width="104" height="22" rx="6" />
          <svg:rect class="soft" x="126" y="28" width="44" height="6" rx="3" />
          <svg:rect class="tool" x="190" y="26" width="10" height="10" rx="2" />
          <svg:rect class="tool tool--on" x="204" y="26" width="10" height="10" rx="2" />
          @for (row of lines; track row) {
            <svg:rect class="soft" x="22" [attr.y]="54 + row * 11" [attr.width]="80 + ((row * 37) % 90)" height="5" rx="2.5" />
          }
          <svg:rect class="match" x="60" y="62" width="34" height="9" rx="2" />
          <svg:rect class="match match--on" x="44" y="84" width="34" height="9" rx="2" />
          <svg:rect class="match" x="96" y="106" width="34" height="9" rx="2" />
        }
        @case ('code-diff') {
          <svg:rect class="panel" x="10" y="12" width="106" height="108" rx="8" />
          <svg:rect class="panel" x="124" y="12" width="106" height="108" rx="8" />
          @for (row of lines; track row) {
            <svg:rect [class]="row === 2 || row === 3 ? 'removed' : 'transparent'" x="10" [attr.y]="20 + row * 14" width="106" height="12" />
            <svg:rect [class]="row === 2 || row === 3 || row === 4 ? 'added' : 'transparent'" x="124" [attr.y]="20 + row * 14" width="106" height="12" />
            <svg:rect class="soft" x="18" [attr.y]="24 + row * 14" [attr.width]="40 + ((row * 23) % 44)" height="4" rx="2" />
            <svg:rect class="soft" x="132" [attr.y]="24 + row * 14" [attr.width]="44 + ((row * 31) % 44)" height="4" rx="2" />
          }
        }
        @case ('code-highlight') {
          <svg:rect class="panel" x="10" y="12" width="220" height="108" rx="10" />
          <svg:rect class="chip-on" x="164" y="20" width="56" height="16" rx="8" />
          <svg:text class="code-text accent-text tab-text" x="192" y="31">SSR</svg:text>
          <svg:rect class="kw" x="22" y="26" width="30" height="5" rx="2.5" />
          <svg:rect class="ty" x="56" y="26" width="44" height="5" rx="2.5" />
          <svg:rect class="soft" x="34" y="42" width="54" height="5" rx="2.5" />
          <svg:rect class="st" x="92" y="42" width="60" height="5" rx="2.5" />
          <svg:rect class="kw" x="34" y="58" width="24" height="5" rx="2.5" />
          <svg:rect class="soft" x="62" y="58" width="80" height="5" rx="2.5" />
          <svg:rect class="cm" x="34" y="74" width="120" height="5" rx="2.5" />
          <svg:rect class="soft" x="34" y="90" width="64" height="5" rx="2.5" />
          <svg:rect class="soft" x="22" y="106" width="12" height="5" rx="2.5" />
        }
        @case ('code-theme') {
          <svg:rect class="panel" x="12" y="14" width="102" height="104" rx="10" />
          <svg:rect class="panel dark-panel" x="126" y="14" width="102" height="104" rx="10" />
          @for (row of rows; track row) {
            <svg:rect class="kw" x="24" [attr.y]="30 + row * 26" width="22" height="6" rx="3" />
            <svg:rect class="st" x="50" [attr.y]="30 + row * 26" width="34" height="6" rx="3" />
            <svg:rect class="cm" x="24" [attr.y]="42 + row * 26" width="60" height="5" rx="2.5" />
            <svg:rect class="kw bright-kw" x="138" [attr.y]="30 + row * 26" width="22" height="6" rx="3" />
            <svg:rect class="st bright-st" x="164" [attr.y]="30 + row * 26" width="34" height="6" rx="3" />
            <svg:rect class="cm" x="138" [attr.y]="42 + row * 26" width="60" height="5" rx="2.5" />
          }
        }
        @case ('util-format') {
          <svg:rect class="panel" x="12" y="16" width="100" height="44" rx="8" />
          <svg:text class="code-text big-text" x="22" y="36">21 Dec</svg:text>
          <svg:text class="code-text" x="22" y="50">2 hours ago</svg:text>
          <svg:rect class="panel accent" x="128" y="16" width="100" height="44" rx="8" />
          <svg:text class="code-text big-text accent-text" x="138" y="36">€1,249.50</svg:text>
          <svg:text class="code-text" x="138" y="50">EUR · de-DE</svg:text>
          <svg:rect class="panel" x="12" y="72" width="100" height="44" rx="8" />
          <svg:text class="code-text big-text" x="22" y="92">3 files</svg:text>
          <svg:text class="code-text" x="22" y="106">1.4 MB</svg:text>
          <svg:rect class="panel" x="128" y="72" width="100" height="44" rx="8" />
          <svg:text class="code-text big-text" x="138" y="92">my-post</svg:text>
          <svg:text class="code-text" x="138" y="106">slug</svg:text>
        }
        @case ('util-forms') {
          <svg:rect class="soft" x="16" y="14" width="40" height="5" rx="2.5" />
          <svg:rect class="panel" x="16" y="24" width="208" height="22" rx="6" />
          <svg:path class="line ok-line" d="M204 31 L208 36 L216 28" />
          <svg:rect class="soft" x="16" y="58" width="56" height="5" rx="2.5" />
          <svg:rect class="panel invalid" x="16" y="68" width="208" height="22" rx="6" />
          <svg:rect class="invalid-text" x="16" y="96" width="96" height="5" rx="2.5" />
          <svg:rect class="tool tool--on" x="16" y="108" width="52" height="14" rx="5" />
          <svg:circle class="dot-accent" cx="216" cy="114" r="4" />
          <svg:rect class="soft" x="150" y="112" width="58" height="5" rx="2.5" />
        }
        @case ('util-state') {
          <svg:rect class="panel" x="10" y="12" width="220" height="22" rx="11" />
          <svg:text class="code-text" x="22" y="27">/orders?status=open&amp;page=2</svg:text>
          @for (row of rows; track row) {
            <svg:rect class="panel" x="10" [attr.y]="44 + row * 22" width="220" height="18" rx="5" />
            <svg:rect class="soft" x="20" [attr.y]="51 + row * 22" width="70" height="4" rx="2" />
            <svg:rect [class]="row === 0 ? 'chip-on' : 'soft'" x="176" [attr.y]="48 + row * 22" width="44" height="10" rx="5" />
          }
          <svg:rect class="tool" x="150" y="112" width="18" height="12" rx="3" />
          <svg:rect class="tool tool--on" x="172" y="112" width="18" height="12" rx="3" />
          <svg:rect class="tool" x="194" y="112" width="18" height="12" rx="3" />
        }
        @case ('util-browser') {
          <svg:rect class="panel" x="12" y="14" width="132" height="94" rx="8" />
          <svg:rect class="soft-box" x="12" y="14" width="132" height="14" rx="8" />
          <svg:rect class="panel" x="156" y="30" width="52" height="88" rx="10" />
          <svg:rect class="soft" x="164" y="44" width="36" height="5" rx="2.5" />
          <svg:rect class="soft" x="164" y="56" width="28" height="5" rx="2.5" />
          <svg:rect class="viewport" x="24" y="44" width="108" height="44" rx="5" />
          <svg:path class="line" d="M78 96 V112 M72 106 L78 112 L84 106" />
          <svg:rect class="chip-on" x="164" y="96" width="36" height="12" rx="6" />
        }
        @case ('util-time') {
          <svg:circle class="panel" cx="70" cy="66" r="46" />
          <svg:path class="line thick" d="M70 66 V36 M70 66 L92 78" />
          <svg:circle class="dot-accent" cx="70" cy="66" r="4" />
          <svg:rect class="panel" x="138" y="30" width="90" height="28" rx="8" />
          <svg:text class="code-text big-text accent-text" x="150" y="49">00:04:59</svg:text>
          <svg:rect class="panel" x="138" y="72" width="90" height="28" rx="8" />
          <svg:text class="code-text big-text" x="150" y="91">in 3 days</svg:text>
        }
        @case ('block-layout') {
          <svg:rect class="panel" x="10" y="12" width="220" height="108" rx="10" />
          <svg:rect class="soft-box" x="10" y="12" width="52" height="108" rx="10" />
          @for (row of lines; track row) {
            <svg:rect [class]="row === 1 ? 'accent-soft' : 'soft'" x="18" [attr.y]="26 + row * 14" width="36" height="8" rx="3" />
          }
          <svg:rect class="soft-box" x="62" y="12" width="168" height="20" />
          <svg:rect class="soft" x="72" y="44" width="80" height="8" rx="4" />
          <svg:rect class="soft-box" x="72" y="60" width="70" height="48" rx="6" />
          <svg:rect class="soft-box" x="150" y="60" width="70" height="48" rx="6" />
        }
        @case ('block-actions') {
          <svg:rect class="panel" x="30" y="12" width="180" height="108" rx="12" />
          <svg:rect class="soft-box" x="40" y="22" width="160" height="20" rx="6" />
          <svg:rect class="soft" x="58" y="30" width="60" height="5" rx="2.5" />
          <svg:circle class="soft-dot" cx="49" cy="32" r="4" />
          @for (row of rows; track row) {
            <svg:rect [class]="row === 0 ? 'accent-soft' : 'transparent'" x="40" [attr.y]="52 + row * 22" width="160" height="18" rx="5" />
            <svg:rect class="soft" x="48" [attr.y]="57 + row * 22" width="10" height="8" rx="2" />
            <svg:rect class="soft" x="64" [attr.y]="59 + row * 22" width="70" height="5" rx="2.5" />
            <svg:rect class="key" x="174" [attr.y]="55 + row * 22" width="18" height="12" rx="3" />
          }
        }
        @case ('block-content') {
          @for (column of rows; track column) {
            <svg:rect class="soft-box" [attr.x]="12 + column * 74" y="12" width="68" height="108" rx="8" />
            <svg:rect class="soft" [attr.x]="20 + column * 74" y="20" width="30" height="5" rx="2.5" />
            <svg:rect [class]="column === 1 ? 'panel accent' : 'panel'" [attr.x]="18 + column * 74" y="32" width="56" height="28" rx="5" />
            <svg:rect class="soft" [attr.x]="24 + column * 74" y="40" width="40" height="4" rx="2" />
            @if (column !== 2) {
              <svg:rect class="panel" [attr.x]="18 + column * 74" y="66" width="56" height="28" rx="5" />
              <svg:rect class="soft" [attr.x]="24 + column * 74" y="74" width="34" height="4" rx="2" />
            }
          }
        }
        @case ('block-prefs') {
          <svg:rect class="panel" x="12" y="14" width="120" height="104" rx="10" />
          @for (swatch of rows; track swatch) {
            <svg:circle [class]="swatch === 0 ? 'dot-accent' : 'soft-dot'" [attr.cx]="34 + swatch * 26" cy="36" r="9" />
          }
          <svg:rect class="tool tool--on" x="24" y="58" width="44" height="14" rx="7" />
          <svg:rect class="tool" x="72" y="58" width="44" height="14" rx="7" />
          <svg:rect class="soft" x="24" y="86" width="90" height="5" rx="2.5" />
          <svg:rect class="soft" x="24" y="98" width="60" height="5" rx="2.5" />
          <svg:rect class="panel" x="144" y="70" width="84" height="48" rx="8" />
          <svg:rect class="soft" x="152" y="80" width="60" height="4" rx="2" />
          <svg:rect class="tool tool--on" x="152" y="98" width="32" height="12" rx="4" />
          <svg:rect class="tool" x="188" y="98" width="32" height="12" rx="4" />
          <svg:rect class="panel" x="144" y="14" width="84" height="44" rx="8" />
          <svg:circle class="ok-dot" cx="160" cy="36" r="5" />
          <svg:rect class="soft" x="172" y="33" width="44" height="5" rx="2.5" />
        }
        @case ('block-effects') {
          @for (piece of confetti; track $index) {
            <svg:rect [class]="piece.accent ? 'accent-fill' : 'soft-dark'" [attr.x]="piece.x" [attr.y]="piece.y" width="6" height="10" rx="1.5" [attr.transform]="'rotate(' + piece.r + ' ' + piece.x + ' ' + piece.y + ')'" />
          }
          <svg:rect class="panel" x="60" y="70" width="120" height="42" rx="10" />
          <svg:circle class="glow" cx="150" cy="80" r="26" />
          <svg:rect class="soft" x="76" y="86" width="60" height="6" rx="3" />
        }
        @case ('qr-code') {
          <svg:rect class="panel" x="72" y="10" width="112" height="112" rx="10" />
          @for (cell of qr; track $index) {
            <svg:rect class="qr" [attr.x]="82 + cell.x * 7" [attr.y]="20 + cell.y * 7" width="6" height="6" rx="1" />
          }
          @for (eye of eyes; track $index) {
            <svg:rect class="qr-eye" [attr.x]="eye.x" [attr.y]="eye.y" width="24" height="24" rx="4" />
            <svg:rect class="qr" [attr.x]="eye.x + 7" [attr.y]="eye.y + 7" width="10" height="10" rx="2" />
          }
        }
        @case ('qr-styles') {
          @for (style of rows; track style) {
            <svg:rect class="panel" [attr.x]="12 + style * 74" y="24" width="68" height="68" rx="8" />
            @for (cell of qrSmall; track $index) {
              @if (style === 1) {
                <svg:circle class="qr-accent" [attr.cx]="22 + style * 74 + cell.x * 8" [attr.cy]="34 + cell.y * 8" r="3.2" />
              } @else {
                <svg:rect [class]="style === 2 ? 'qr-grad' : 'qr'" [attr.x]="19 + style * 74 + cell.x * 8" [attr.y]="31 + cell.y * 8" width="6.5" height="6.5" [attr.rx]="style === 2 ? 3 : 1" />
              }
            }
          }
          <svg:rect class="soft" x="24" y="104" width="44" height="5" rx="2.5" />
          <svg:rect class="soft" x="98" y="104" width="44" height="5" rx="2.5" />
          <svg:rect class="soft" x="172" y="104" width="44" height="5" rx="2.5" />
        }
        @case ('qr-logo') {
          <svg:rect class="panel" x="72" y="10" width="112" height="112" rx="10" />
          @for (cell of qr; track $index) {
            @if (!(cell.x > 4 && cell.x < 10 && cell.y > 4 && cell.y < 10)) {
              <svg:rect class="qr" [attr.x]="82 + cell.x * 7" [attr.y]="20 + cell.y * 7" width="6" height="6" rx="1" />
            }
          }
          <svg:rect class="panel accent" x="113" y="51" width="30" height="30" rx="8" />
          <svg:path class="spark" d="M128 56 L131 64 L139 66 L131 68 L128 76 L125 68 L117 66 L125 64 Z" />
        }
        @case ('qr-engine') {
          <svg:rect class="panel" x="12" y="16" width="120" height="100" rx="8" />
          <svg:text class="code-text" x="22" y="36">qrToSvg(text, {{ '{' }}</svg:text>
          <svg:text class="code-text" x="30" y="52">dots: 'round',</svg:text>
          <svg:text class="code-text" x="30" y="68">level: 'Q',</svg:text>
          <svg:text class="code-text" x="22" y="84">{{ '}' }})</svg:text>
          <svg:path class="line accent" d="M138 66 H154 M148 60 L154 66 L148 72" />
          <svg:rect class="panel" x="160" y="30" width="68" height="68" rx="8" />
          @for (cell of qrSmall; track $index) {
            <svg:rect class="qr" [attr.x]="167 + cell.x * 8" [attr.y]="37 + cell.y * 8" width="6.5" height="6.5" rx="1" />
          }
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
    .thick {
      stroke-width: 2.4;
    }
    .area-fill {
      fill: color-mix(in srgb, var(--tx-primary-base) 14%, transparent);
    }
    .ring-track,
    .ring {
      fill: none;
      stroke-width: 14;
    }
    .ring-track {
      stroke: var(--docs-fill-strong);
    }
    .accent-ring {
      stroke: var(--tx-primary-base);
    }
    .ring-2 {
      stroke: color-mix(in srgb, var(--tx-primary-base) 55%, var(--docs-panel));
    }
    .ring-3 {
      stroke: color-mix(in srgb, var(--tx-primary-base) 28%, var(--docs-panel));
    }
    .wick {
      stroke: color-mix(in srgb, var(--tx-text-muted) 80%, transparent);
      stroke-width: 1.4;
    }
    .body {
      fill: color-mix(in srgb, var(--tx-text-muted) 60%, var(--docs-panel));
    }
    .wick.up {
      stroke: var(--tx-primary-base);
    }
    .body.up {
      fill: var(--tx-primary-base);
    }
    .heat {
      fill: var(--tx-primary-base);
    }
    .bar-node {
      fill: color-mix(in srgb, var(--tx-text-muted) 70%, var(--docs-panel));
    }
    .flow {
      fill: color-mix(in srgb, var(--tx-text-muted) 18%, transparent);
    }
    .accent-flow {
      fill: color-mix(in srgb, var(--tx-primary-base) 28%, transparent);
    }
    .dot-accent {
      fill: var(--tx-primary-base);
    }
    .band {
      fill: color-mix(in srgb, var(--tx-primary-base) 10%, transparent);
    }
    .goal {
      fill: none;
      stroke: color-mix(in srgb, var(--tx-text-muted) 70%, transparent);
      stroke-width: 1.4;
      stroke-dasharray: 6 4;
    }
    .marker-line {
      fill: none;
      stroke: var(--tx-warn-base, var(--tx-text-muted));
      stroke-width: 1.4;
    }
    .tag {
      fill: color-mix(in srgb, var(--tx-primary-base) 30%, transparent);
    }
    .tag--warn {
      fill: color-mix(in srgb, var(--tx-warn-base, var(--tx-text-muted)) 35%, transparent);
    }
    .window {
      fill: color-mix(in srgb, var(--tx-primary-base) 16%, transparent);
      stroke: var(--tx-primary-base);
      stroke-width: 1.4;
    }
    .dark-panel {
      fill: var(--tx-surface-900);
    }
    .bright {
      fill: color-mix(in srgb, var(--tx-primary-base) 70%, var(--tx-surface-0));
    }
    .faded {
      opacity: 0.55;
    }
    .pulse {
      fill: color-mix(in srgb, var(--tx-primary-base) 22%, transparent);
    }
    .tool {
      fill: var(--docs-fill-strong);
    }
    .tool--on {
      fill: var(--tx-primary-base);
    }
    .slash {
      fill: var(--tx-primary-base);
      font: 700 12px var(--tx-font-mono);
    }
    .callout {
      fill: color-mix(in srgb, var(--tx-primary-base) 10%, transparent);
    }
    .callout-bar {
      fill: var(--tx-primary-base);
    }
    .mountain {
      fill: color-mix(in srgb, var(--tx-primary-base) 30%, transparent);
    }
    .chip-on {
      fill: color-mix(in srgb, var(--tx-primary-base) 20%, transparent);
      stroke: var(--tx-primary-base);
    }
    .transparent {
      fill: transparent;
    }
    .soft-dot {
      fill: var(--docs-fill-strong);
    }
    .emoji {
      fill: color-mix(in srgb, var(--tx-warn-base, var(--tx-primary-base)) 30%, var(--docs-panel));
      stroke: color-mix(in srgb, var(--tx-text-muted) 60%, transparent);
    }
    .invalid {
      stroke: var(--tx-danger-base, var(--tx-text-muted));
    }
    .invalid-text {
      fill: color-mix(in srgb, var(--tx-danger-base, var(--tx-text-muted)) 60%, transparent);
    }
    .code-text {
      fill: var(--tx-text-muted);
      font: 9px var(--tx-font-mono);
    }
    .accent-text {
      fill: var(--tx-primary-base);
    }
    .heading {
      fill: color-mix(in srgb, var(--tx-text-muted) 45%, transparent);
    }
    .lock {
      fill: color-mix(in srgb, var(--tx-primary-base) 14%, transparent);
      stroke: var(--tx-primary-base);
    }
    .selection {
      fill: color-mix(in srgb, var(--tx-primary-base) 20%, transparent);
    }
    .spark {
      fill: var(--tx-primary-base);
    }
    .kw {
      fill: color-mix(in srgb, var(--tx-help-base) 80%, transparent);
    }
    .ty {
      fill: color-mix(in srgb, var(--tx-info-base) 80%, transparent);
    }
    .st {
      fill: color-mix(in srgb, var(--tx-warn-base) 75%, transparent);
    }
    .cm {
      fill: color-mix(in srgb, var(--tx-success-base) 55%, transparent);
    }
    .bright-kw {
      fill: color-mix(in srgb, var(--tx-help-base) 60%, var(--tx-surface-0));
    }
    .bright-st {
      fill: color-mix(in srgb, var(--tx-warn-base) 60%, var(--tx-surface-0));
    }
    .cursor {
      fill: var(--tx-primary-base);
    }
    .tab-text {
      text-anchor: middle;
    }
    .match {
      fill: color-mix(in srgb, var(--tx-warn-base, var(--tx-primary-base)) 30%, transparent);
    }
    .match--on {
      fill: color-mix(in srgb, var(--tx-warn-base, var(--tx-primary-base)) 60%, transparent);
    }
    .removed {
      fill: color-mix(in srgb, var(--tx-danger-base, var(--tx-text-muted)) 16%, transparent);
    }
    .added {
      fill: color-mix(in srgb, var(--tx-success-base, var(--tx-primary-base)) 18%, transparent);
    }
    .big-text {
      font-size: 12px;
      font-weight: 700;
      fill: var(--tx-text-primary);
    }
    .ok-line {
      stroke: var(--tx-success-base);
    }
    .ok-dot {
      fill: var(--tx-success-base);
    }
    .soft-dark {
      fill: color-mix(in srgb, var(--tx-text-muted) 45%, transparent);
    }
    .glow {
      fill: color-mix(in srgb, var(--tx-primary-base) 18%, transparent);
    }
    .qr {
      fill: var(--tx-text-primary);
    }
    .qr-accent {
      fill: var(--tx-primary-base);
    }
    .qr-grad {
      fill: color-mix(in srgb, var(--tx-primary-base) 60%, var(--tx-help-base));
    }
    .qr-eye {
      fill: none;
      stroke: var(--tx-text-primary);
      stroke-width: 3.5;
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
  readonly bars = [0, 1, 2, 3, 4, 5];
  readonly tools = [0, 1, 2, 3, 4, 5, 6, 7];
  readonly four = [0, 1, 2, 3];
  readonly lines = [0, 1, 2, 3, 4, 5];
  readonly confetti = [
    { x: 30, y: 20, r: 20, accent: true },
    { x: 58, y: 40, r: -30, accent: false },
    { x: 88, y: 16, r: 45, accent: true },
    { x: 120, y: 34, r: -15, accent: false },
    { x: 150, y: 14, r: 30, accent: true },
    { x: 182, y: 38, r: -40, accent: false },
    { x: 210, y: 22, r: 10, accent: true },
    { x: 44, y: 60, r: 60, accent: false },
    { x: 196, y: 64, r: -20, accent: true },
  ];
  readonly qr = Array.from({ length: 13 * 13 }, (_, index) => ({ x: index % 13, y: Math.floor(index / 13) })).filter(
    (cell) => !((cell.x < 4 && cell.y < 4) || (cell.x > 8 && cell.y < 4) || (cell.x < 4 && cell.y > 8)) && (cell.x * 7 + cell.y * 13 + cell.x * cell.y) % 3 === 0,
  );
  readonly eyes = [
    { x: 82, y: 20 },
    { x: 144, y: 20 },
    { x: 82, y: 82 },
  ];
  readonly qrSmall = Array.from({ length: 49 }, (_, index) => ({ x: index % 7, y: Math.floor(index / 7) })).filter((cell) => (cell.x * 5 + cell.y * 3 + cell.x * cell.y) % 3 !== 1);
  readonly langs = [{ label: 'html' }, { label: 'css' }, { label: 'ts' }, { label: 'json' }];
  readonly candles = [
    { x: 30, high: 52, low: 96, top: 60, height: 26, up: true, volume: 10 },
    { x: 56, high: 40, low: 82, top: 48, height: 24, up: true, volume: 14 },
    { x: 82, high: 44, low: 92, top: 52, height: 30, up: false, volume: 8 },
    { x: 108, high: 30, low: 76, top: 36, height: 30, up: true, volume: 16 },
    { x: 134, high: 24, low: 64, top: 30, height: 22, up: true, volume: 12 },
    { x: 160, high: 34, low: 78, top: 40, height: 26, up: false, volume: 9 },
    { x: 186, high: 18, low: 58, top: 24, height: 24, up: true, volume: 18 },
    { x: 212, high: 14, low: 50, top: 18, height: 22, up: true, volume: 13 },
  ];

  heat(row: number, column: number): number {
    return Math.round((0.12 + (((row * 5 + column * 3) % 7) / 7) * 0.88) * 100) / 100;
  }
}
