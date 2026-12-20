import type {ComponentPropsWithoutRef} from 'react'

type DateProps = Omit<ComponentPropsWithoutRef<'input'>,'type'>

// Size the frame independently of the platform's native date picker.
export function TripDateInput(props:DateProps){
  return <span className="trip-date-field"><input {...props} type="date"/></span>
}
