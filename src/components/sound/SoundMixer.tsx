import { useShallow } from 'zustand/react/shallow';
import { MAX_ZEN_LAYERS, useSettingsStore, ZEN_TRACKS } from '../../store/useSettingsStore';
import type { ZenTrack } from '../../store/useSettingsStore';
import { ZEN_TRACK_LABELS } from '../../services/sound.service';

/** Layer up to three ambient tracks, each with its own volume. */
export const SoundMixer = () => {
  const { zenLayers, addZenLayer, removeZenLayer, updateZenLayer } = useSettingsStore(useShallow((state) => ({
    zenLayers: state.zenLayers,
    addZenLayer: state.addZenLayer,
    removeZenLayer: state.removeZenLayer,
    updateZenLayer: state.updateZenLayer,
  })));

  const usedTracks = new Set(zenLayers.map((layer) => layer.track));
  const nextFreeTrack = ZEN_TRACKS.find((track) => !usedTracks.has(track));
  const canAdd = zenLayers.length < MAX_ZEN_LAYERS && nextFreeTrack !== undefined;

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-sm text-white mb-1">Sound mix (up to {MAX_ZEN_LAYERS} layers)</legend>
      {zenLayers.map((layer, index) => (
        <div key={index} className="flex flex-col gap-2 rounded-xl bg-white/5 p-3">
          <div className="flex items-center gap-2">
            <label htmlFor={`zen-layer-track-${index}`} className="sr-only">Layer {index + 1} sound</label>
            <select
              id={`zen-layer-track-${index}`}
              value={layer.track}
              onChange={(e) => updateZenLayer(index, { track: e.target.value as ZenTrack })}
              className="flex-1 border border-white/20 bg-white/10 text-white rounded-xl px-3 py-2 focus:ring-2 focus:ring-white/50 focus:outline-none"
            >
              {ZEN_TRACKS.map((track) => (
                <option key={track} value={track} disabled={track !== layer.track && usedTracks.has(track)}>
                  {ZEN_TRACK_LABELS[track]}
                </option>
              ))}
            </select>
            {zenLayers.length > 1 && (
              <button
                type="button"
                onClick={() => removeZenLayer(index)}
                className="rounded-lg px-2 py-1.5 text-xs text-white/80 hover:bg-white/10 hover:text-white"
                aria-label={`Remove ${ZEN_TRACK_LABELS[layer.track]} layer`}
              >
                Remove
              </button>
            )}
          </div>
          <label htmlFor={`zen-layer-volume-${index}`} className="text-xs text-white/80">
            {ZEN_TRACK_LABELS[layer.track]} volume
          </label>
          <input
            id={`zen-layer-volume-${index}`}
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={layer.volume}
            onChange={(e) => updateZenLayer(index, { volume: parseFloat(e.target.value) })}
            aria-valuetext={`${Math.round(layer.volume * 100)}%`}
            className="w-full accent-(--theme-primary)"
          />
        </div>
      ))}
      {canAdd && (
        <button
          type="button"
          onClick={() => addZenLayer(nextFreeTrack)}
          className="self-start rounded-xl border border-white/20 px-3 py-2 text-xs font-medium text-white hover:border-white/40"
        >
          + Add layer
        </button>
      )}
    </fieldset>
  );
};
