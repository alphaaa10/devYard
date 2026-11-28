import { Link } from 'react-router-dom';
import { ArrowRight, Code, Users, Zap, Search, Upload, TrendingUp, Star, Github } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import gsap from 'gsap';
import MagneticButton from '../components/MagneticButton';

let introHasPlayed = false;

const splitTextToChars = (text: string) => {
  return text.split('').map((char, index) => (
    <span key={index} className="inline-block intro-char whitespace-pre">
      {char === ' ' ? '\u00A0' : char}
    </span>
  ));
};

const LandingPage = () => {
  const [animatedStats, setAnimatedStats] = useState([0, 0, 0, 0]);
  const [introFinished, setIntroFinished] = useState(() => introHasPlayed);
  const heroRef = useRef<HTMLDivElement>(null);
  const revealLeftRef = useRef<HTMLDivElement>(null);
  const revealRightRef = useRef<HTMLDivElement>(null);
  const introContainerRef = useRef<HTMLDivElement>(null);
  const introTextRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const statsInView = useInView(statsRef, { once: true, margin: '-100px' });

  const features = [
    {
      icon: Code,
      title: 'Discover Projects',
      description: 'Browse through a curated collection of unfinished engineering projects waiting for the right hands.',
      span: 'col-span-2',
    },
    {
      icon: Users,
      title: 'Connect & Collaborate',
      description: 'Find like-minded developers and continue building amazing projects together.',
      span: 'row-span-2',
    },
    {
      icon: Zap,
      title: 'AI-Powered Insights',
      description: 'Get intelligent project health reports and roadmaps to accelerate development.',
      span: 'col-span-1',
    },
  ];

  const stats = [
    { number: 25, label: 'Projects Available', suffix: '+' },
    { number: 500, label: 'Active Developers', suffix: '+' },
    { number: 89, label: 'Success Rate', suffix: '%' },
    { number: 24, label: 'Avg. Response Time', suffix: 'h' },
  ];

  const testimonials = [
    {
      name: "Sarah Chen",
      role: "Full Stack Developer",
      company: "Tech Startup",
      quote: "Found an amazing ML project that became my first successful SaaS. The community support was incredible!",
      avatar: "https://images.unsplash.com/photo-1494790108755-2616b612b786?w=100&h=100&fit=crop&crop=face"
    },
    {
      name: "Marcus Rodriguez",
      role: "Senior Engineer",
      company: "Fortune 500",
      quote: "Uploaded my abandoned React Native app and watched it flourish under new maintainers. Great platform!",
      avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=face"
    }
  ];

  const recentProjects = [
    { name: "AI Chat Assistant", tech: "Python, OpenAI", status: "Just adopted!", details: "GPT-4 based conversational agent with memory persistence and multi-modal support." },
    { name: "E-commerce Dashboard", tech: "React, Node.js", status: "2 interested", details: "Real-time analytics dashboard with Stripe integration and inventory management." },
    { name: "Mobile Fitness Tracker", tech: "React Native", status: "New today", details: "Cross-platform fitness app with HealthKit/Google Fit API and social challenges." },
    { name: "DevOps Pipeline Tool", tech: "Go, Docker", status: "3 interested", details: "CI/CD automation tool with Kubernetes orchestration and Slack notifications." },
    { name: "Crypto Portfolio Tracker", tech: "TypeScript, Web3", status: "New today", details: "Multi-chain portfolio with DeFi yield tracking and real-time price alerts." },
  ];

  // Animate stats on mount
  useEffect(() => {
    const animateStats = () => {
      stats.forEach((stat, index) => {
        let current = 0;
        const increment = stat.number / 50;
        const timer = setInterval(() => {
          current += increment;
          if (current >= stat.number) {
            current = stat.number;
            clearInterval(timer);
          }
          setAnimatedStats(prev => {
            const newStats = [...prev];
            newStats[index] = Math.floor(current);
            return newStats;
          });
        }, 40);
      });
    };

    const timer = setTimeout(animateStats, 500);
    return () => clearTimeout(timer);
  }, []);

  // GSAP Hero Reveal & Intro Sequence
  useEffect(() => {
    if (introHasPlayed) {
      if (introContainerRef.current) introContainerRef.current.style.display = 'none';
      if (revealLeftRef.current) revealLeftRef.current.style.display = 'none';
      if (revealRightRef.current) revealRightRef.current.style.display = 'none';
      return;
    }

    const tl = gsap.timeline({
      onComplete: () => {
        setIntroFinished(true);
        introHasPlayed = true;
      }
    });
    
    if (introContainerRef.current && introTextRef.current && revealLeftRef.current && revealRightRef.current) {
      const chars = introTextRef.current.querySelectorAll('.intro-char');
      
      // Animate Intro Text IN
      tl.fromTo(chars, 
        { opacity: 0, scale: 0, y: 50, rotationX: -90, filter: 'blur(10px)' },
        { opacity: 1, scale: 1, y: 0, rotationX: 0, filter: 'blur(0px)', duration: 0.4, ease: 'back.out(1.7)', stagger: 0.01 }
      )
      // Scatter OUT (ultra fast)
      .to(chars, {
        opacity: 0,
        scale: "random(2, 5)",
        x: "random(-500, 500)",
        y: "random(-500, 500)",
        rotationX: "random(-360, 360)",
        rotationY: "random(-360, 360)",
        rotationZ: "random(-360, 360)",
        filter: 'blur(20px)',
        duration: 0.9,
        ease: 'power4.in',
        stagger: 0.019,
        delay: 0,
      })
      .set(introContainerRef.current, { display: 'none' })
      // Then open panels
      .to([revealLeftRef.current, revealRightRef.current], {
        scaleX: 0,
        duration: 1,
        ease: 'power4.inOut',
        stagger: 0.16,
      }, "-=1.5");
    }

    return () => {
      tl.kill();
    };
  }, []);

  // Stagger animation variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.12,
        delayChildren: 0.2, // Now triggered by introFinished
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 30 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.6, ease: "easeOut" as const },
    },
  };

  const scrollCarouselRef = useRef<HTMLDivElement>(null);

  return (
    <div className="min-h-screen bg-background relative">
      {/* Intro Animation Sequence */}
      <div 
        ref={introContainerRef}
        className="fixed inset-0 z-[70] bg-[#030014] flex flex-col items-center justify-center pointer-events-none"
      >
        <div ref={introTextRef} className="text-center px-8 max-w-7xl mx-auto w-full" style={{ perspective: '1000px' }}>
          <h2 className="text-[6vw] md:text-[5vw] leading-tight font-medium text-white drop-shadow-lg">
            {splitTextToChars('Do you have a ')}
            <span className="text-cyan-400 font-bold drop-shadow-[0_0_20px_rgba(6,182,212,0.6)]" style={{ fontFamily: "'Archivo Black', sans-serif" }}>
              {splitTextToChars('Unfinished Project?')}
            </span>
          </h2>
        </div>
      </div>

      {/* GSAP Reveal Overlay */}
      <div
        ref={revealLeftRef}
        className="fixed inset-0 z-[60] bg-[#030014] origin-left pointer-events-none border-r border-white/5"
        style={{ clipPath: 'inset(0 50% 0 0)' }}
      />
      <div
        ref={revealRightRef}
        className="fixed inset-0 z-[60] bg-[#030014] origin-right pointer-events-none border-l border-white/5"
        style={{ clipPath: 'inset(0 0 0 50%)' }}
      />

      {/* Background Waves */}
      <div className="bg-waves"></div>

      {/* Hero Section */}
      <section ref={heroRef} className="relative min-h-screen flex items-center justify-center overflow-hidden pt-16">
        
        {/* Animated Orbs */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="orb w-32 h-32 top-1/4 left-[15%] animate-pulse" style={{ animationDuration: '4s' }} />
          <div className="orb w-48 h-48 bottom-1/4 right-[10%] opacity-60" style={{ animation: 'meshMove 20s infinite alternate-reverse' }} />
          <div className="orb w-20 h-20 top-1/3 right-[20%] opacity-80" style={{ animation: 'meshMove 15s infinite alternate' }} />
        </div>

        {/* Faint Background Code */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none flex justify-between px-4 lg:px-20 items-center drop-shadow-[0_0_15px_rgba(6,182,212,0.3)]">
          <div className="glass rounded-2xl p-6 border-white/5 bg-[#030014]/60 shadow-2xl backdrop-blur-sm -rotate-[4deg] opacity-60 hover:opacity-100 transition-opacity">
            <pre className="font-mono text-sm leading-relaxed whitespace-pre text-left">
              <div className="flex gap-4">
                <span className="text-white/20 select-none">01</span>
                <span><span className="text-purple-400">function</span> <span className="text-cyan-300">connectIdeas</span><span className="text-white/50">() {'{'}</span></span>
              </div>
              <div className="flex gap-4">
                <span className="text-white/20 select-none">02</span>
                <span className="pl-4"><span className="text-purple-400">let</span> ideas = <span className="text-cyan-300">find</span><span className="text-white/50">();</span></span>
              </div>
              <div className="flex gap-4">
                <span className="text-white/20 select-none">03</span>
                <span className="pl-4"><span className="text-purple-400">let</span> devs = <span className="text-cyan-300">connect</span><span className="text-white/50">();</span></span>
              </div>
              <div className="flex gap-4">
                <span className="text-white/20 select-none">04</span>
                <span className="pl-4"><span className="text-purple-400">return</span> <span className="text-emerald-400">success</span><span className="text-white/50">();</span></span>
              </div>
              <div className="flex gap-4">
                <span className="text-white/20 select-none">05</span>
                <span className="text-white/50">{'}'}</span>
              </div>
              <div className="flex gap-4 mt-2">
                <span className="text-white/20 select-none">06</span>
                <span className="text-emerald-500/50 italic">// Building the future</span>
              </div>
            </pre>
          </div>

          <div className="glass rounded-2xl p-6 border-white/5 bg-[#030014]/60 shadow-2xl backdrop-blur-sm rotate-[4deg] opacity-60 hover:opacity-100 transition-opacity">
            <pre className="font-mono text-sm leading-relaxed whitespace-pre text-left">
              <div className="flex gap-4">
                <span className="text-white/20 select-none">01</span>
                <span><span className="text-purple-400">const</span> project = <span className="text-white/50">{'{'}</span></span>
              </div>
              <div className="flex gap-4">
                <span className="text-white/20 select-none">02</span>
                <span className="pl-4"><span className="text-cyan-300">id</span><span className="text-white/50">:</span> <span className="text-amber-300">'dev-yard'</span><span className="text-white/50">,</span></span>
              </div>
              <div className="flex gap-4">
                <span className="text-white/20 select-none">03</span>
                <span className="pl-4"><span className="text-cyan-300">purpose</span><span className="text-white/50">:</span> <span className="text-amber-300">'revive_ideas'</span><span className="text-white/50">,</span></span>
              </div>
              <div className="flex gap-4">
                <span className="text-white/20 select-none">04</span>
                <span className="pl-4"><span className="text-cyan-300">impact</span><span className="text-white/50">:</span> <span className="text-amber-300">'real_world'</span></span>
              </div>
              <div className="flex gap-4">
                <span className="text-white/20 select-none">05</span>
                <span className="text-white/50">{'}'};</span>
              </div>
            </pre>
          </div>
        </div>

        <motion.div
          className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center"
          variants={containerVariants}
          initial="hidden"
          animate={introFinished ? "visible" : "hidden"}
        >
          {/* Trust Badge */}
          <motion.div variants={itemVariants} className="mb-10">
            <div className="inline-flex items-center gap-2 glass rounded-pill px-5 py-2.5 text-sm text-white/70">
              <Users className="h-4 w-4 text-cyan-400" />
              Trusted by <span className="text-cyan-400 font-bold">500+</span> developers worldwide
            </div>
          </motion.div>

          {/* Main Heading */}
          <motion.h1 variants={itemVariants} className="text-hero mb-6 max-w-5xl mx-auto">
            Marketplace for{' '}
            <span className="text-gradient drop-shadow-lg">
              Unfinished Engineering Projects
            </span>
          </motion.h1>
          
          <motion.p variants={itemVariants} className="text-body-lg text-white/60 mb-12 max-w-3xl mx-auto leading-relaxed">
            Give abandoned side projects a second chance. Connect with developers, 
            adopt fascinating projects, and turn great ideas into reality.
          </motion.p>

          {/* Quick Search Bar */}
          <motion.div variants={itemVariants} className="max-w-2xl mx-auto mb-12">
            <div className="relative flex items-center glass-search rounded-pill p-1">
              <Search className="absolute left-6 h-5 w-5 text-white/40" />
              <input
                type="text"
                placeholder="Search projects by tech stack, domain, or keywords..."
                className="w-full bg-transparent px-6 py-4 pl-14 text-white placeholder-white/30 focus:outline-none transition-all text-sm"
              />
              <Link
                to="/browse"
                data-cursor="Search"
                className="btn-glow px-8 py-3 rounded-pill text-white text-sm font-semibold transition-all ml-2"
              >
                Search
              </Link>
            </div>
          </motion.div>
          
          {/* CTA Buttons */}
          <motion.div variants={itemVariants} className="flex flex-col sm:flex-row gap-6 justify-center mb-12">
            <MagneticButton>
              <Link
                to="/browse"
                data-cursor="Browse"
                className="group btn-glow px-10 py-4 rounded-pill font-semibold text-sm tracking-wide flex items-center justify-center gap-3 transition-all text-white"
              >
                <Search className="h-5 w-5" />
                Browse Projects
                <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform" />
              </Link>
            </MagneticButton>
            <MagneticButton>
              <Link
                to="/upload"
                data-cursor="Upload"
                className="group btn-glow-outline px-10 py-4 rounded-pill font-semibold text-sm tracking-wide text-white flex items-center justify-center gap-3 transition-all"
              >
                <Upload className="h-5 w-5" />
                Upload Project
                <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform opacity-0 -translate-x-2 group-hover:opacity-100" />
              </Link>
            </MagneticButton>
          </motion.div>

          {/* Recent Activity Ticker */}
          <motion.div variants={itemVariants} className="text-xs text-white/50 flex items-center justify-center gap-4 font-mono">
            <span className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" /> Live: React Dashboard just got adopted</span>
            <span className="text-white/20">•</span>
            <span>Python ML project trending</span>
            <span className="text-white/20">•</span>
            <span>3 new uploads today</span>
          </motion.div>
        </motion.div>
      </section>

      {/* Stats Section */}
      <section ref={statsRef} className="py-24 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map((stat, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 40 }}
                animate={statsInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.6, delay: index * 0.1, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="glass glass-hover rounded-2xl p-6 transition-all">
                  <div className="text-left">
                    <div style={{ fontSize: 'clamp(2rem, 4vw, 4rem)' }} className="font-heading leading-none text-white mb-2">
                      {animatedStats[index]}{stat.suffix}
                    </div>
                    <div className="text-white/40 text-sm font-medium">{stat.label}</div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Features — Bento Box Grid */}
      <section id="how-it-works" className="py-24 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            className="text-center mb-16"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-100px' }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="inline-block glass rounded-pill px-5 py-2 text-white/50 text-sm font-medium mb-6">
              How Dev-Yard Works
            </div>
            <h2 className="text-display mb-6 max-w-4xl mx-auto">
              Transforming abandoned code into collaborative success stories
            </h2>
            <p className="text-body-lg text-white/40 max-w-3xl mx-auto">
              Our platform connects passionate developers with unfinished projects, creating opportunities for innovation and growth
            </p>
          </motion.div>

          {/* Bento Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 auto-rows-[280px]">
            {features.map((feature, index) => (
              <motion.div
                key={index}
                className={`${feature.span} group`}
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-50px' }}
                transition={{ duration: 0.6, delay: index * 0.1, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="glass glass-hover rounded-2xl p-8 h-full flex flex-col justify-between transition-all duration-300 group-hover:scale-[1.02]">
                  <div>
                    <div className="w-14 h-14 rounded-xl glass flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
                      <feature.icon className="h-6 w-6 text-white/70" />
                    </div>
                    <h3 className="text-xl font-heading mb-3 text-white">
                      {feature.title}
                    </h3>
                    <p className="text-white/40 leading-relaxed text-sm">
                      {feature.description}
                    </p>
                  </div>
                  <div className="flex items-center text-white/30 text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity mt-4">
                    Learn more <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                  </div>
                </div>
              </motion.div>
            ))}

            {/* Decorative bento cell */}
            <motion.div
              className="col-span-1 md:col-span-2"
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={{ duration: 0.6, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="glass rounded-2xl p-8 h-full flex items-center justify-center relative overflow-hidden">
                <div className="absolute inset-0 opacity-[0.03]">
                  <div
                    className="w-full h-full"
                    style={{
                      backgroundImage: `linear-gradient(rgba(255,255,255,0.15) 1px, transparent 1px),
                                       linear-gradient(90deg, rgba(255,255,255,0.15) 1px, transparent 1px)`,
                      backgroundSize: '40px 40px',
                    }}
                  />
                </div>
                <div className="text-center relative z-10">
                  <div className="font-heading text-[clamp(1.2rem,2vw,2rem)] text-white/20 uppercase tracking-wider mb-3">
                    25+ Projects Waiting
                  </div>
                  <p className="text-white/30 text-sm">Ready to be adopted and brought to life</p>
                  <MagneticButton className="mt-6">
                    <Link
                      to="/browse"
                      data-cursor="View"
                      className="inline-flex items-center gap-2 glass glass-hover rounded-pill px-6 py-3 text-sm text-white/60 hover:text-white transition-all"
                    >
                      Start Exploring <ArrowRight className="h-4 w-4" />
                    </Link>
                  </MagneticButton>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section id="success-stories" className="py-24 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            className="text-center mb-16"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-100px' }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            <h2 className="text-display mb-4">
              Success Stories
            </h2>
            <p className="text-body-lg text-white/40">
              Real developers, real transformations
            </p>
          </motion.div>

          <div className="grid lg:grid-cols-2 gap-4 mb-16">
            {testimonials.map((testimonial, index) => (
              <motion.div
                key={index}
                className="glass glass-hover rounded-2xl p-8 transition-all"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-50px' }}
                transition={{ duration: 0.6, delay: index * 0.1, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="flex items-start gap-4 mb-6">
                  <img 
                    src={testimonial.avatar} 
                    alt={testimonial.name}
                    className="w-11 h-11 rounded-full object-cover ring-2 ring-white/10"
                  />
                  <div>
                    <h4 className="font-semibold text-white text-sm">{testimonial.name}</h4>
                    <p className="text-white/40 text-xs">{testimonial.role} at {testimonial.company}</p>
                  </div>
                  <div className="flex gap-0.5 ml-auto">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 text-amber-400 fill-current" />
                    ))}
                  </div>
                </div>
                <p className="text-white/50 text-sm italic leading-relaxed">"{testimonial.quote}"</p>
              </motion.div>
            ))}
          </div>

          {/* Trending Projects — Horizontal Scroll-Snap Carousel */}
          <motion.div
            className="glass rounded-2xl p-8"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-50px' }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-heading text-white">
                🔥 Trending Projects
              </h3>
              <Link to="/browse" className="text-white/40 hover:text-white text-sm font-medium flex items-center transition-colors">
                View all <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Link>
            </div>

            {/* Carousel */}
            <div
              ref={scrollCarouselRef}
              className="flex gap-4 overflow-x-auto pb-2"
              data-cursor="Drag"
              style={{
                scrollSnapType: 'x mandatory',
                WebkitOverflowScrolling: 'touch',
              }}
            >
              {recentProjects.map((project, index) => (
                <div
                  key={index}
                  className="group flex-shrink-0 w-[300px] glass glass-hover rounded-xl p-5 cursor-pointer transition-all duration-300"
                  style={{ scrollSnapAlign: 'start' }}
                >
                  {/* Visible always */}
                  <div className="flex items-center gap-2 mb-3">
                    <Github className="h-4 w-4 text-white/30" />
                    <span className="font-medium text-white text-sm">{project.name}</span>
                  </div>
                  <p className="text-white/40 text-xs mb-3">{project.tech}</p>
                  <span className="inline-block bg-emerald-500/20 text-emerald-300 text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-pill font-medium">
                    {project.status}
                  </span>

                  {/* Reveal on hover */}
                  <div className="max-h-0 overflow-hidden group-hover:max-h-40 transition-all duration-500 ease-out">
                    <div className="pt-4 mt-4 border-t border-white/5">
                      <p className="text-white/30 text-xs leading-relaxed">{project.details}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            className="glass rounded-3xl p-12 md:p-16 text-center relative overflow-hidden"
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-100px' }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* Subtle gradient accent */}
            <div className="absolute inset-0 opacity-[0.04] pointer-events-none">
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] rounded-full bg-gradient-to-b from-violet-500 to-transparent blur-[80px]" />
            </div>

            <div className="relative z-10">
              <h2 className="text-display mb-6">
                Ready to Revive Amazing Projects?
              </h2>
              <p className="text-body-lg text-white/40 mb-10 max-w-3xl mx-auto">
                Join thousands of developers giving life to abandoned projects and building the next big thing together.
              </p>
              
              <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
                <MagneticButton>
                  <Link
                    to="/browse"
                    data-cursor="View"
                    className="group glass glass-hover px-8 py-4 rounded-pill font-semibold text-sm tracking-wide uppercase flex items-center justify-center gap-3 transition-all"
                  >
                    <TrendingUp className="h-4 w-4" />
                    Start Exploring
                    <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                  </Link>
                </MagneticButton>
                <MagneticButton>
                  <Link
                    to="/upload"
                    data-cursor="View"
                    className="group border border-white/10 hover:border-white/20 px-8 py-4 rounded-pill font-semibold text-sm tracking-wide uppercase text-white/60 hover:text-white flex items-center justify-center gap-3 transition-all"
                  >
                    Share Your Project
                  </Link>
                </MagneticButton>
              </div>

              <p className="text-white/20 text-xs tracking-wide">
                No credit card required • Free to browse • Instant access
              </p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5 py-16 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-4 gap-8">
            <div>
              <div className="flex items-center space-x-2 mb-4">
                <Code className="h-6 w-6 text-white/50" />
                <span className="font-heading text-sm tracking-tight text-white">DEV-YARD</span>
              </div>
              <p className="text-white/30 text-sm leading-relaxed">
                Giving abandoned projects a second chance to become something amazing.
              </p>
            </div>
            <div>
              <h4 className="font-heading text-xs tracking-wider text-white/60 mb-4 uppercase">Platform</h4>
              <ul className="space-y-2.5">
                <li><Link to="/browse" className="text-white/30 hover:text-white text-sm transition-colors">Browse Projects</Link></li>
                <li><Link to="/upload" className="text-white/30 hover:text-white text-sm transition-colors">Upload Project</Link></li>
                <li><a href="#how-it-works" className="text-white/30 hover:text-white text-sm transition-colors">How It Works</a></li>
                <li><a href="#success-stories" className="text-white/30 hover:text-white text-sm transition-colors">Success Stories</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-heading text-xs tracking-wider text-white/60 mb-4 uppercase">Community</h4>
              <ul className="space-y-2.5">
                <li><a href="#" className="text-white/30 hover:text-white text-sm transition-colors">Developer Forum</a></li>
                <li><a href="#" className="text-white/30 hover:text-white text-sm transition-colors">Discord</a></li>
                <li><a href="#" className="text-white/30 hover:text-white text-sm transition-colors">GitHub</a></li>
                <li><a href="#" className="text-white/30 hover:text-white text-sm transition-colors">Blog</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-heading text-xs tracking-wider text-white/60 mb-4 uppercase">Support</h4>
              <ul className="space-y-2.5">
                <li><a href="#" className="text-white/30 hover:text-white text-sm transition-colors">Documentation</a></li>
                <li><a href="#" className="text-white/30 hover:text-white text-sm transition-colors">Help Center</a></li>
                <li><a href="#" className="text-white/30 hover:text-white text-sm transition-colors">Contact Us</a></li>
                <li><a href="#" className="text-white/30 hover:text-white text-sm transition-colors">Privacy Policy</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-white/5 pt-8 mt-8 text-center text-white/20 text-xs tracking-wide">
            <p>&copy; 2024 Dev-Yard. All rights reserved. Made with ❤️ for the developer community.</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;