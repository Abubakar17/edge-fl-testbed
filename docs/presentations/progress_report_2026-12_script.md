# Speaker script: progress report, December 2026

The same text is in the speaker notes of each slide (PowerPoint: View → Notes, or Presenter View).
Target: about 15 minutes at a calm pace, slides 1 to 17. Slides 18 onward are for questions.

## Slide 1: Title

Good morning. I'm Abubakar, and this is a progress report on my project work with Professor Ferro.

The project is a testbed: a small network of real edge boards on which I run distributed optimization algorithms and measure how they behave. In the next fifteen minutes I'll show what is built and measured so far, what I learned from it, and how the plan changed after our last meeting. I'll finish with the next steps and a few questions where I need your input.

## Slide 2: Motivation

Why build a testbed at all?

On the left is what we know. Algorithms like consensus ADMM, which Boyd and colleagues describe in their 2011 monograph, and federated learning, from McMahan and colleagues in 2017, come with convergence guarantees. But those guarantees assume that every node and every link works, and most experiments run on one machine that pretends to be many nodes.

On the right is what that hides. Real boards are not equal: in my own measurements the ARM board is three to four times slower than the x86 board. Real links drop, delay and lose packets. And if there is a coordinator, losing it stops everything. None of this shows up in a simulation, so it has to be measured on hardware.

## Slide 3: Research question

So this is the question the project is built around.

How does graph-based, or decentralized, optimization behave on real, heterogeneous edge boards when things go wrong: when nodes crash, links get worse, some nodes are slow, or the topology changes? And how does that compare with the classic star setup, where a coordinator collects everything?

To answer it I work from the bottom up. First I measure what communication between the boards costs. Then I implement the algorithms myself and check them against a problem whose exact answer is known. Only then do I inject faults. And at the end the same machinery is applied to a constrained engineering problem.

## Slide 4: Roadmap

Here is the whole project on one line.

Phase zero was setting up the repository and the boards. Phase one measured communication between the boards. Both are done. Phase two, distributed optimization, is where I am now: the first two steps are done and work in simulation, and the next three move it onto the hardware and onto general graphs. Phase three is the main contribution, the resilience experiments, planned for January. Phase four applies everything to a constrained problem, and phase five is the write-up in the first half of February.

I'll now go through what is done, phase by phase.

## Slide 5: Testbed

This is the testbed as it runs today.

At the top is the ODROID-H3+, an x86 board with four cores. It is the coordinator, and it also gives the other boards internet access through NAT and acts as their time server. The ARM boards, the ODROID-N2Ls, have no clock battery, so without it their clocks are wrong after every reboot, and that even broke HTTPS.

Everything sits on its own subnet behind one gigabit switch. The first N2L is online. It connects through a USB 2.0 Ethernet adapter, because USB 3.0 adapters are reported as unreliable on that board, and that caps it at about 300 megabits per second. The laptop only controls the runs; its port is 100 megabits, so it never takes part in measurements.

The test suite passes on both architectures, and an Ansible playbook is ready to bring up the remaining boards with one command.

## Slide 6: Phase 1: throughput

Phase one asked a simple question: what does it cost to send a message from one board to another?

I wrote a small gRPC service with echo, upload and download calls, and sent messages from one kilobyte to fifty megabytes between the H3+ and the N2L. The grey bars are the raw network, measured with iperf3. The blue bars are gRPC with a fifty-megabyte message.

gRPC gets 86 to 89 percent of the raw link. So the software layer adds very little for big messages. The real limit is the USB 2.0 adapter on the N2L, at around 300 megabits per second, and the N2L is about 8 percent slower at sending than at receiving.

## Slide 7: Phase 1: small messages

For small messages the picture is different, and this result matters later.

A one-kilobyte call takes about 1.7 milliseconds when the H3+ is the server, but about 3.7 milliseconds when an N2L is the server, whichever way the data goes. So small messages are limited by the CPU of the server, not by the network.

I fitted a simple model: a fixed cost of 1.7 milliseconds plus the size divided by the bandwidth. It predicts every measurement within 4 percent, from one kilobyte to fifty megabytes. It is in Appendix A.

Two consequences. First, in a decentralized graph every board is also a server, so every N2L pays that higher cost. Second, the vectors we exchange in optimization are only 16 kilobytes, so the fixed cost per message dominates, and the number of rounds, not the bandwidth, decides how long a run takes.

## Slide 8: Phase 2: the validation problem

Phase two needs a problem where we know the right answer, so that every distributed run can be checked exactly.

Professor Ferro gave me a weighted ridge regression on the colon-cancer gene-expression data from Alon and colleagues: 62 patients, 2000 genes, labels plus or minus one. Because every weight lambda is positive, the problem is strongly convex and has exactly one minimizer, and that minimizer comes from a closed-form linear system.

I solved that system directly; the gradient at the solution is at machine precision. From then on, every distributed run is scored by its relative distance to this x-star.

I also ported his MATLAB ADMM to Python: it reaches ten to the minus eight in 37 iterations, and 22 with the faster dual step. Details are in Appendix B.

## Slide 9: Phase 2: consensus ADMM

To distribute the problem, I split the 62 rows of the data across N nodes. Each node keeps its own rows private; only vectors travel.

This is consensus ADMM in the star form from Boyd's monograph. In each round the coordinator sends the current consensus vector z down to every node. Each node updates its dual variable, solves a small local problem that fits its own rows while staying close to z, and sends back one vector, w-i. The coordinator adds those up in a fixed order and solves for the new z. Both messages are 2000 numbers, so 16 kilobytes.

One trick makes the node step cheap: with the Woodbury identity, a node solves a system the size of its own rows, ten to thirty-one, instead of a 2000 by 2000 system. That is about forty times faster than the dense version, and it also removes an accuracy floor that the explicit inverse had.

## Slide 10: Phase 2: correctness

Before measuring anything, I needed to be sure the distributed code is correct. Three numbers.

First: with one node, the distributed code gives exactly the same numbers as the centralized reference, bit for bit, over all eighty iterations. So the coordinator and node plumbing adds nothing.

Second: with two to six nodes it reaches the exact optimum with an error of about two times ten to the minus twelve.

Third: I ran the same script on the laptop, the H3+ and the N2L, and the number of rounds is identical on all three.

One caveat I found along the way: the laptop and the H3+ use the same NumPy, but their iterates differ in the eleventh digit, because the math library picks different routines for each processor. So "bit for bit" can only be required on the same machine. That is now a rule for the hardware runs.

## Slide 11: Phase 2: choosing rho

This chart shows the one parameter that matters most: the penalty rho. On the horizontal axis is rho, and on the vertical axis the number of rounds needed to get within ten to the minus eight of the optimum. The grey line is one node; the others are two, three and six nodes.

For one node, the rho of 0.8 from the original script is close to the best. But as soon as there are two or more nodes, 0.8 needs around twelve hundred rounds, while a rho around three needs two to five hundred. The curve is U-shaped: if rho is too small, each node fits its own rows and the nodes take a long time to agree; if it is too large, everyone stays near z and each round makes very little progress.

More nodes also need more rounds, because each node sees fewer rows. For the hardware runs I'll pick rho per N: about three for two to four nodes, about 1.5 for six or more.

## Slide 12: Phase 2: cost per round

I also timed the node step on all three machines. For a node with 31 rows, it takes 70 microseconds on the laptop, 94 on the H3+, and 367 on the N2L. So the N2L is three to four times slower than the H3+. On a real network that makes it a natural straggler, which is useful for the resilience experiments.

But compare it with the orange bar. From the phase one model, the two messages of a round should cost between 2.6 and 4.6 milliseconds. Even on the slowest board, computing is about a tenth of a round; communication is about ninety percent.

So the run time on the boards will be decided by the number of rounds, which is why choosing rho well, as on the previous slide, matters more than making the node step faster.

## Slide 13: New direction

At our meeting on the eleventh of December, the direction of the project changed, and this slide shows how.

Before, the plan was classic federated learning: a star with one coordinator, the Flower framework, deep-learning models, and a model to predict how long a round takes.

Now, the end goal is graph-based optimization, where every node is both client and server and only talks to its neighbours. The question is resilience, not speed: the problems are small, and what matters is what happens when parts of the system fail. And the problems are engineering optimization problems, including a constrained one that Professor Ferro will provide.

One thing stays: the star version still runs on the boards first. It is the smallest real step onto the hardware, and it is the baseline for the resilience story, because with a coordinator, one failure stops everything.

## Slide 14: Next steps

Here is the plan from now to February.

Next week, step 2.2: the star ADMM I just showed you runs over gRPC on the real boards, with the H3+ as coordinator and the N2Ls as workers. It is done when each node's numbers match the simulator bit for bit on the same machine, and within ten to the minus ten across machines. In parallel I'm running the Ansible playbook so all the lab boards come up with one command.

The week after, step 2.3: a decentralized simulator with no coordinator at all. I'll implement decentralized ADMM, following Shi and colleagues, and compare it with gradient tracking, following Nedić and colleagues, on rings, grids, complete graphs and random graphs. Then 2.4 turns that into a real peer-to-peer node on the boards.

January, which is lighter because of exams, is for the fault-injection tools and the first resilience runs, and phase four once the constrained problem arrives. The first half of February is for the remaining experiments, the report and the handover.

## Slide 15: Phase 3 design

This is the core of the project: the resilience experiments.

On the left are the five kinds of fault I plan to inject on the real boards. Crash a node and bring it back. Cut a single link with a firewall rule. Add delay or packet loss on a link with Linux tc netem. Use the slow N2Ls next to the fast H3+ as natural stragglers. And change the topology in the middle of a run.

Each fault runs on four topologies: the star with its coordinator, a ring, a grid, and a complete graph. For each run I measure three things: does it still converge, how close does it get to the exact optimum, and how quickly does it recover after the fault.

My expectation is that the star stops completely when its coordinator fails, while the graphs slow down but keep going. Phase three is there to measure how true that is, and by how much.

## Slide 16: Open questions

Before I close, there are five decisions where I need your input, because they shape the next phases.

One: for the decentralized algorithm, do you prefer decentralized ADMM, gradient tracking, or a comparison of both?
Two: is it fine to start with synchronous rounds and move to asynchronous ones later?
Three: of the failures on the previous slide, which matter most to you?
Four: for the constrained problem, when can I expect it, how big is it, and does it come with a reference solution?
And five: for the six credits, is resilience on the ridge problem enough, with the constrained problem as an extension, or is the constrained problem required?

## Slide 17: Conclusions

To sum up, four points.

One: the testbed works. gRPC between the boards reaches 86 to 90 percent of the raw link, and a small message costs about 1.7 milliseconds.

Two: the distributed ADMM is validated. It reaches the exact optimum to ten to the minus twelve and behaves identically on x86 and ARM.

Three: on the boards, rounds, not computation, will set the cost, so rho has to be tuned for each number of nodes.

And four: next comes the star on the boards this month, then decentralized graphs, fault injection in January, and the write-up in February.

All the code, results and logs are in the repository. Thank you, and I'd welcome your questions and feedback.

## Slide 18: References

(No need to present this slide. It lists the sources cited on the slides.)

## Slide 19: Appendix A

(Backup for questions about the Phase 1 model: measured echo times against the two-parameter model.)

## Slide 20: Appendix B

(Backup for questions about the reference implementation and the match with the MATLAB code. The exact comparison still needs the MATLAB objective values.)

## Slide 21: Appendix C

(Backup for questions about compute timings on each board.)
