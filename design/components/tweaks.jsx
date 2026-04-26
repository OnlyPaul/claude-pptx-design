// App-level Tweaks bridge. These are SHELL-level knobs only.
// The user's deck brings its own design system; we don't expose deck
// variant pickers here.

window.AppTweaks = ({ tweaks, setTweak }) => {
  if (!window.TweaksPanel) return null;
  const T = window.TweaksPanel;
  const Section = window.TweakSection;
  const Slider  = window.TweakSlider;
  const Toggle  = window.TweakToggle;
  const Radio   = window.TweakRadio;
  const Color   = window.TweakColor;
  return (
    <T title="App design tweaks">
      <Section title="Window">
        <Radio label="Window chrome" value={tweaks.chrome} onChange={(v) => setTweak("chrome", v)}
               options={[{label:"Frameless",value:"frameless"},{label:"macOS",value:"macos"}]}/>
        <Radio label="Wallpaper" value={tweaks.wallpaper} onChange={(v) => setTweak("wallpaper", v)}
               options={[{label:"Aurora",value:"aurora"},{label:"Slate",value:"slate"},{label:"Plum",value:"plum"}]}/>
        <Slider label="Glass blur" min={8} max={40} step={2} value={tweaks.glassBlur} onChange={(v) => setTweak("glassBlur", v)}/>
      </Section>
      <Section title="Workspace">
        <Slider label="Chat rail width" min={300} max={460} step={10} value={tweaks.chatWidth} onChange={(v) => setTweak("chatWidth", v)}/>
        <Toggle label="Show file activity inline" value={tweaks.showActivity} onChange={(v) => setTweak("showActivity", v)}/>
        <Radio label="Viewer letterbox" value={tweaks.letterbox} onChange={(v) => setTweak("letterbox", v)}
               options={[{label:"Soft",value:"soft"},{label:"Black",value:"black"},{label:"Match",value:"match"}]}/>
      </Section>
      <Section title="Accent">
        <Color label="Accent color" value={tweaks.accent} onChange={(v) => setTweak("accent", v)}/>
      </Section>
      <Section title="Screen">
        <Radio label="Active screen" value={tweaks.screen} onChange={(v) => setTweak("screen", v)}
               options={[{label:"Doctor",value:"doctor"},{label:"Library",value:"gallery"},{label:"Composer",value:"composer"},{label:"Workspace",value:"workspace"}]}/>
      </Section>
    </T>
  );
};
