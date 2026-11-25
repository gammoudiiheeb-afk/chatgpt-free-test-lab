import { compileDirector, installDirector } from '/engine/unified-director.js';
import { storyPlan } from '/examples/director-v1/plan.js';
installDirector(compileDirector(storyPlan));
