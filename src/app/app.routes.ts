import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth-guard';
import { sessionUnavailableRoute } from './core/auth/session-unavailable';

export const routes: Routes = [
  {
    path: 'welcome',
    title: 'Welcome to Pixora',
    loadComponent: () => import('./welcome/welcome').then((m) => m.Welcome),
  },
  {
    path: '',
    pathMatch: 'full',
    title: 'Pixora',
    canActivate: [authGuard],
    loadComponent: () => import('./start/start').then((m) => m.Start),
  },
  {
    path: 'account',
    title: 'My account · Pixora',
    canActivate: [authGuard],
    loadComponent: () => import('./account/account').then((m) => m.Account),
  },
  {
    path: 'u/:username',
    title: 'Profile · Pixora',
    canActivate: [authGuard],
    loadComponent: () => import('./profile/profile').then((m) => m.Profile),
  },
  {
    path: 'u/:username/followers',
    title: 'Followers · Pixora',
    data: { list: 'followers' },
    canActivate: [authGuard],
    loadComponent: () => import('./profile/user-list').then((m) => m.UserList),
  },
  {
    path: 'u/:username/following',
    title: 'Following · Pixora',
    data: { list: 'following' },
    canActivate: [authGuard],
    loadComponent: () => import('./profile/user-list').then((m) => m.UserList),
  },
  {
    path: 'profile/edit',
    title: 'Edit profile · Pixora',
    canActivate: [authGuard],
    loadComponent: () => import('./profile/edit-profile').then((m) => m.EditProfile),
  },
  sessionUnavailableRoute,
  { path: '**', redirectTo: '' },
];
