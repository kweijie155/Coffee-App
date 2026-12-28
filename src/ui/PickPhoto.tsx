import type { ReactNode } from 'react';
import { Icon } from './Icon';

interface Props { onPick: (files: File[]) => void; className?: string; busy?: boolean; several?: boolean; children?: ReactNode }

// Opens the camera at once.
export const TakePhoto = (props: Props) => <PickPhoto camera {...props}>{props.children ?? <><Icon name="camera" />Take a photo</>}</PickPhoto>;

// Opens the photos that are already there. On an iPhone this is its own menu.
export const ChoosePhoto = (props: Props) => <PickPhoto {...props}>{props.children ?? <><Icon name="photos" />Choose a photo</>}</PickPhoto>;

// The browser's own field for a file can't be made to look like the app, so it is
// hidden and its label is the button.
const PickPhoto = ({ onPick, className = 'button', busy = false, several = false, camera = false, children }: Props & { camera?: boolean }) => (
  <label className={busy ? `${className} busy` : className}>
    <input
      type="file" accept="image/*" className="visually-hidden" disabled={busy}
      multiple={several} capture={camera ? 'environment' : undefined}
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = ''; // so the same photo can be picked again
        if (files.length > 0) onPick(files);
      }}
    />
    {children}
  </label>
);
