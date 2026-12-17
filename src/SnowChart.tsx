import { BarChart, ResponsiveContainer, Bar, XAxis, Tooltip } from 'recharts'
export default function SnowChart({ days }: { days: { day: string; inches: number }[] }) {
  return <ResponsiveContainer width="100%" height={165}><BarChart data={days} margin={{ top: 25 }}>
      <XAxis dataKey="day" interval={0} fontSize={12} stroke="#b7ccea" /><Tooltip contentStyle={{ background: '#122036' }} />
      <Bar dataKey="inches" fill="#66cfff" label={{ position: 'top', fill: 'white' }} />
    </BarChart></ResponsiveContainer>
}
