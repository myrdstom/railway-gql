import { Autocomplete, TextField, createFilterOptions } from "@mui/material";
import { PRESETS, findPreset, type Preset } from "../../lib/presets/presets";
import { PresetOption } from "./PresetOption";

const filter = createFilterOptions<Preset>({
  stringify: (p) => `${p.label} ${p.image} ${p.description}`,
});

interface ImagePickerProps {
  image: string;
  onImageChange: (image: string) => void;
  onPresetSelect: (preset: Preset) => void;
}

export function ImagePicker({ image, onImageChange, onPresetSelect }: ImagePickerProps) {
  return (
    <Autocomplete<Preset, false, false, true>
      freeSolo
      options={PRESETS}
      inputValue={image}
      onInputChange={(_e, value) => onImageChange(value)}
      onChange={(_e, value) => {
        if (value && typeof value !== "string") onPresetSelect(value);
      }}
      getOptionLabel={(o) => (typeof o === "string" ? o : o.image)}
      filterOptions={(options, state) => (findPreset(state.inputValue) ? options : filter(options, state))}
      renderOption={(props, preset) => <PresetOption key={preset.image} props={props} preset={preset} />}
      renderInput={(params) => (
        <TextField
          {...params}
          required
          label="Docker image"
          placeholder="Pick a preset or type any image, e.g. ghcr.io/owner/app:tag"
          helperText="Presets all fit the Free plan. You can also type any public image."
        />
      )}
    />
  );
}
