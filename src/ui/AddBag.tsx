import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { hand } from '../app/handover';
import { Icon } from './Icon';
import { TakePhoto } from './PickPhoto';

// Opens the camera for a new bag, from any screen. The form then reads the photo.
export function PhotoOfBag({ className, children }: { className?: string; children?: ReactNode }) {
  const navigate = useNavigate();
  return <TakePhoto className={className} onPick={(files) => navigate('/bags/new', { state: { photo: hand(files) } })}>{children}</TakePhoto>;
}

// Two ways to a new bag in one button: the camera, or the form.
export const AddBag = () => (
  <div className="add-bag">
    <PhotoOfBag className="add-bag-photo"><Icon name="camera" /><span className="visually-hidden">Take a photo of a new bag</span></PhotoOfBag>
    <Link to="/bags/new">Add a bag</Link>
  </div>
);

// Nothing here yet: the camera first, and typing for a bag without a readable label.
export const FirstBag = () => (
  <>
    <PhotoOfBag className="button primary"><Icon name="camera" />Take a photo of the bag</PhotoOfBag>
    <Link className="link" to="/bags/new">Choose a photo, or type it in</Link>
  </>
);
