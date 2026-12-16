import { Route, Routes } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { Account } from '@/pages/Account'
import { Connect } from '@/pages/Connect'
import { Design } from '@/pages/Design'
import { Home } from '@/pages/Home'
import { Privacy, Terms } from '@/pages/Legal'
import { Login } from '@/pages/Login'
import { NotFound } from '@/pages/NotFound'
import { Plans } from '@/pages/Plans'
import { Register } from '@/pages/Register'

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Home />} />
        <Route path="entrar" element={<Login />} />
        <Route path="registro" element={<Register />} />
        <Route path="planes" element={<Plans />} />
        <Route path="privacidad" element={<Privacy />} />
        <Route path="terminos" element={<Terms />} />
        <Route element={<RequireAuth />}>
          <Route path="cuenta" element={<Account />} />
          <Route path="conectar" element={<Connect />} />
        </Route>
        {import.meta.env.DEV && <Route path="diseno" element={<Design />} />}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
