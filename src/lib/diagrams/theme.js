// @ts-nocheck
// From the bookmd-mermaid prototype (../bookmd-mermaid).
// Mermaid theme variables matched to the BookMD look (stone neutrals, orange accent).
// Used for the diagram types the BookMD flowchart renderer does not draw itself.

const font = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';

export const mermaidThemes = {
  light: {
    darkMode: false, fontFamily: font, fontSize: '14px', background: 'transparent',
    primaryColor: '#ffffff', primaryBorderColor: '#d6d3d1', primaryTextColor: '#292524',
    secondaryColor: '#fff7ed', secondaryBorderColor: '#fdba74', secondaryTextColor: '#292524',
    tertiaryColor: '#f5f5f4', tertiaryBorderColor: '#e7e5e4', tertiaryTextColor: '#292524',
    lineColor: '#a8a29e', textColor: '#44403c', mainBkg: '#ffffff', nodeBorder: '#d6d3d1',
    clusterBkg: '#fafaf9', clusterBorder: '#e7e5e4', titleColor: '#292524',
    edgeLabelBackground: '#ffffff',
    noteBkgColor: '#fff7ed', noteBorderColor: '#fdba74', noteTextColor: '#44403c',
    actorBkg: '#ffffff', actorBorder: '#d6d3d1', actorTextColor: '#292524', actorLineColor: '#d6d3d1',
    signalColor: '#78716c', signalTextColor: '#44403c', labelBoxBkgColor: '#fff7ed', labelBoxBorderColor: '#fdba74',
    activationBkgColor: '#fff7ed', activationBorderColor: '#fb923c', sequenceNumberColor: '#ffffff',
    pie1: '#ea580c', pie2: '#78716c', pie3: '#fdba74', pie4: '#a8a29e', pie5: '#c2410c', pie6: '#d6d3d1',
    git0: '#ea580c', git1: '#78716c', git2: '#0d9488', git3: '#a8a29e',
    // Gantt
    sectionBkgColor: '#fafaf9', altSectionBkgColor: '#ffffff', sectionBkgColor2: '#fafaf9',
    taskBkgColor: '#fed7aa', taskBorderColor: '#fdba74', taskTextColor: '#431407', taskTextLightColor: '#431407',
    taskTextDarkColor: '#431407', taskTextOutsideColor: '#44403c', taskTextClickableColor: '#c2410c',
    activeTaskBkgColor: '#fb923c', activeTaskBorderColor: '#ea580c',
    doneTaskBkgColor: '#e7e5e4', doneTaskBorderColor: '#d6d3d1',
    critBkgColor: '#c2410c', critBorderColor: '#9a3412',
    gridColor: '#e7e5e4', todayLineColor: '#ea580c', excludeBkgColor: '#f5f5f4',
  },
  dark: {
    darkMode: true, fontFamily: font, fontSize: '14px', background: 'transparent',
    primaryColor: '#292524', primaryBorderColor: '#57534e', primaryTextColor: '#f5f5f4',
    secondaryColor: '#3b1d0e', secondaryBorderColor: '#c2410c', secondaryTextColor: '#f5f5f4',
    tertiaryColor: '#1c1917', tertiaryBorderColor: '#44403c', tertiaryTextColor: '#e7e5e4',
    lineColor: '#78716c', textColor: '#d6d3d1', mainBkg: '#292524', nodeBorder: '#57534e',
    clusterBkg: '#1c1917', clusterBorder: '#44403c', titleColor: '#f5f5f4',
    edgeLabelBackground: '#1c1917',
    noteBkgColor: '#3b1d0e', noteBorderColor: '#c2410c', noteTextColor: '#e7e5e4',
    actorBkg: '#292524', actorBorder: '#57534e', actorTextColor: '#f5f5f4', actorLineColor: '#57534e',
    signalColor: '#a8a29e', signalTextColor: '#d6d3d1', labelBoxBkgColor: '#3b1d0e', labelBoxBorderColor: '#c2410c',
    activationBkgColor: '#3b1d0e', activationBorderColor: '#f97316', sequenceNumberColor: '#1c1917',
    pie1: '#f97316', pie2: '#a8a29e', pie3: '#9a3412', pie4: '#57534e', pie5: '#fdba74', pie6: '#44403c',
    git0: '#f97316', git1: '#a8a29e', git2: '#2dd4bf', git3: '#57534e',
    sectionBkgColor: '#1c1917', altSectionBkgColor: '#211e1c', sectionBkgColor2: '#1c1917',
    taskBkgColor: '#7c2d12', taskBorderColor: '#9a3412', taskTextColor: '#ffedd5', taskTextLightColor: '#ffedd5',
    taskTextDarkColor: '#ffedd5', taskTextOutsideColor: '#d6d3d1', taskTextClickableColor: '#fdba74',
    activeTaskBkgColor: '#ea580c', activeTaskBorderColor: '#f97316',
    doneTaskBkgColor: '#44403c', doneTaskBorderColor: '#57534e',
    critBkgColor: '#f97316', critBorderColor: '#fdba74',
    gridColor: '#292524', todayLineColor: '#f97316', excludeBkgColor: '#292524',
  },
};

// Finishing touches Mermaid has no setting for. Mermaid scopes this CSS to the diagram.
const themeCSS = `
  rect.actor { rx: 8px; ry: 8px; stroke-width: 1.25px; }
  .actor-line { stroke-dasharray: 2 5; stroke-linecap: round; }
  .messageLine0, .messageLine1 { stroke-width: 1.5px; }
  .messageText { font-size: 13.5px; }
  .loopLine { stroke-dasharray: 3 4; stroke-width: 1.25px; }
  .labelBox { rx: 4px; ry: 4px; }
  .labelText, .labelText > tspan { font-weight: 600; font-size: 12px; }
  .loopText, .loopText > tspan { font-size: 12.5px; font-style: italic; }
  rect.note { rx: 6px; ry: 6px; }
  .sequenceNumber { font-size: 11px; font-weight: 600; }
  rect[class^=activation] { rx: 2px; ry: 2px; }
  .task { rx: 5px; ry: 5px; stroke-width: 1px; }
  .taskText, .taskTextOutsideRight, .taskTextOutsideLeft { font-size: 12.5px; font-weight: 500; }
  .sectionTitle { font-size: 12.5px; font-weight: 600; }
  .grid .tick line { stroke-dasharray: 2 4; }
  .grid .tick text { font-size: 11.5px; }
  .grid path { stroke-width: 0; }
  .titleText { font-size: 15px; font-weight: 600; }
  .milestone { rx: 2px; }
  g.classGroup rect, .node rect { rx: 8px; ry: 8px; }
  .relation { stroke-width: 1.4px; }
  .edgeLabel, .edgeLabel p { font-size: 12.5px; }
`;

export function mermaidConfig(theme, width) {
  return {
    startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true,
    theme: 'base', themeVariables: mermaidThemes[theme === 'dark' ? 'dark' : 'light'], themeCSS,
    fontFamily: font,
    flowchart: { curve: 'basis', padding: 14, nodeSpacing: 36, rankSpacing: 44, htmlLabels: false },
    sequence: { actorMargin: 48, width: 130, height: 44, boxMargin: 10, boxTextMargin: 6, noteMargin: 12, messageMargin: 34, mirrorActors: false, wrap: true, actorFontWeight: 600, messageFontSize: 13.5, noteFontSize: 13, actorFontSize: 14 },
    gantt: {
      useWidth: width ? Math.max(320, width) : undefined, barHeight: 26, barGap: 8, topPadding: 50,
      leftPadding: width && width < 520 ? 70 : 100, rightPadding: 16, gridLineStartPadding: 36,
      fontSize: 13, sectionFontSize: 13, numberSectionStyles: 2,
    },
    class: { padding: 10 },
  };
}
