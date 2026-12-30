import { Component } from '@angular/core';

import { Routes } from '@angular/router';
import { TodoList } from './todo-list/todo-list';

@Component({ template: `Login Page` })
class Login {}
@Component({ template: `Registration Page` })
class Registration {}
@Component({ template: `NotFound Page` })
class NotFound {}

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./todo-list/todo-list').then((m) => m.TodoList),
  },
  {
    path: 'login',
    component: Login,
  },
  {
    path: 'register',
    component: Registration,
  },
  { path: '**', component: NotFound },
];
