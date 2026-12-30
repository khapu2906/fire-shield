// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import 'zone.js';
import '@angular/compiler';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
// The built package, not lib/: what an application installs.
import {
  RBAC, RBACService,
  CanPermissionDirective, HasRoleDirective, CannotPermissionDirective, DeniedDirective, NotDeniedDirective,
} from '../../dist/index.mjs';

@Component({
  standalone: true,
  imports: [CanPermissionDirective, HasRoleDirective, CannotPermissionDirective, DeniedDirective, NotDeniedDirective],
  template: `
    <i *fsCanPermission="'post:write'">can-yes</i><i *fsCanPermission="'user:delete'">can-no</i>
    <i *fsHasRole="'editor'">role-yes</i><i *fsHasRole="'admin'">role-no</i>
    <i *fsCannotPermission="'user:delete'">cannot-yes</i><i *fsCannotPermission="'post:write'">cannot-no</i>
    <i *fsDenied="'post:delete'">denied-yes</i><i *fsDenied="'post:write'">denied-no</i>
    <i *fsNotDenied="'post:write'">notdenied-yes</i><i *fsNotDenied="'post:delete'">notdenied-no</i>
  `,
})
class Host {}

describe('built package', () => {
  beforeAll(() => {
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders every directive and follows the user', () => {
    const rbac = new RBAC();
    rbac.createRole('editor', ['post:write', 'post:delete']);
    const service = TestBed.inject(RBACService);
    service.initialize(rbac, { id: 'u1', roles: ['editor'] });
    service.denyPermission('post:delete');

    const fixture = TestBed.createComponent(Host);
    const shown = () => {
      fixture.detectChanges();
      return Array.from(fixture.nativeElement.querySelectorAll('i'), (e: any) => e.textContent);
    };

    expect(shown()).toEqual(['can-yes', 'role-yes', 'cannot-yes', 'denied-yes', 'notdenied-yes']);
    service.setUser({ id: 'u2', roles: [] });
    expect(shown()).toEqual(['cannot-yes', 'cannot-no', 'notdenied-yes', 'notdenied-no']);
  });

  // An application's ahead-of-time build only links a library that carries these.
  it('ships what an ahead-of-time build needs', () => {
    const dist = (file: string) => readFileSync(resolve(__dirname, '../../dist', file), 'utf8');
    expect(dist('index.mjs')).toContain('ɵɵngDeclareDirective');
    expect(dist('index.mjs')).toContain('ɵɵngDeclareInjectable');
    expect(dist('index.mjs')).not.toContain('static {');
    expect(dist('can.directive.d.ts')).toContain('ɵɵDirectiveDeclaration');
  });
});
