import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { MiniRecording } from './app/meetings/mini-recording';
import { appConfig } from './app/app.config';

bootstrapApplication(location.hash === '#mini' ? MiniRecording : App, appConfig).catch((err: unknown) => console.error(err));
