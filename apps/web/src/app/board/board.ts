import { Component } from '@angular/core';

/** The start page. T-11 adds the list of requests. */
@Component({
  selector: 'app-board',
  template: `<section class="hero">
    <div class="wrap">
      <div class="pitch"><h1 tabindex="-1">What should we build next?</h1></div>
    </div>
  </section>`,
})
export class Board {}
