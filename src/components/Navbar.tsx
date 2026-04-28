import { Link, useLocation } from 'react-router-dom';
import { Code2, Upload, Search } from 'lucide-react';
import { SignedIn, SignedOut, SignInButton, SignUpButton, UserButton } from '@clerk/clerk-react';

const Navbar = () => {
  const location = useLocation();

  const isActive = (path: string) => {
    return location.pathname === path;
  };

  return (
    <nav className="fixed top-0 w-full z-50 bg-background/80 backdrop-blur-xl border-b border-white/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <Link to="/" className="flex items-center space-x-2">
            <Code2 className="h-7 w-7 text-white" />
            <span className="text-xl font-heading tracking-tight text-white">
              DEV-YARD
            </span>
          </Link>

          <div className="flex items-center space-x-4">
            <Link
              to="/browse"
              className={`flex items-center space-x-1.5 px-3 py-2 rounded-pill text-sm font-medium transition-all duration-300 ${
                isActive('/browse')
                  ? 'bg-white/10 text-white'
                  : 'text-white/50 hover:text-white hover:bg-white/5'
              }`}
            >
              <Search className="h-4 w-4" />
              <span>Browse</span>
            </Link>
            
            <Link
              to="/upload"
              data-cursor="View"
              className={`flex items-center space-x-1.5 px-4 py-2 rounded-pill text-sm font-medium transition-all duration-300 glass glass-hover ${
                isActive('/upload')
                  ? 'text-white border-white/20'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              <Upload className="h-4 w-4" />
              <span>Upload</span>
            </Link>

            {/* Auth Section */}
            <div className="flex items-center space-x-3">
              <SignedOut>
                <SignInButton mode="modal">
                  <button className="px-4 py-2 text-sm font-medium text-white/60 hover:text-white transition-colors rounded-pill border border-white/10 hover:border-white/20">Sign In</button>
                </SignInButton>
                <SignUpButton mode="modal">
                  <button className="px-4 py-2 text-sm font-medium text-white bg-white/10 hover:bg-white/15 rounded-pill transition-all">Sign Up</button>
                </SignUpButton>
              </SignedOut>
              <SignedIn>
                <UserButton afterSignOutUrl="/" />
              </SignedIn>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;