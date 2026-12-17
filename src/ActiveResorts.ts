import {createContext, useContext} from 'react'
import {resorts, type Resort} from './resorts'

export const ActiveResorts = createContext<Resort[]>(resorts)
export const useResorts = () => useContext(ActiveResorts)
