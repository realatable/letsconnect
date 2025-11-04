import { useStripe, Elements, PaymentElement, useElements } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import { useEffect, useState } from 'react';
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Sparkles, Check } from 'lucide-react';
import { Link, useLocation } from 'wouter';

if (!import.meta.env.VITE_STRIPE_PUBLIC_KEY) {
  throw new Error('Missing required Stripe key: VITE_STRIPE_PUBLIC_KEY');
}
const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLIC_KEY);

const CheckoutForm = () => {
  const stripe = useStripe();
  const elements = useElements();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [, setLocation] = useLocation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!stripe || !elements) {
      return;
    }

    setIsLoading(true);

    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/billing?subscription=success`,
      },
    });

    if (error) {
      toast({
        title: "Subscription Failed",
        description: error.message,
        variant: "destructive",
      });
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-6">
      {/* Left: Benefits */}
      <Card className="bg-gradient-to-br from-purple-50 to-blue-50 border-purple-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-purple-900">
            <Sparkles className="h-5 w-5" />
            Pro Connect Benefits
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-center py-4">
            <div className="text-4xl font-bold text-purple-900">$7.99</div>
            <div className="text-sm text-purple-700">per month</div>
            <div className="text-lg font-semibold text-purple-800 mt-2">Unlimited scans</div>
          </div>
          
          <div className="space-y-3 pt-4 border-t border-purple-200">
            <div className="flex items-start gap-2">
              <Check className="h-5 w-5 text-purple-600 flex-shrink-0 mt-0.5" />
              <div>
                <div className="font-medium text-purple-900">Unlimited Scans</div>
                <div className="text-sm text-purple-700">Connect without counting credits</div>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Check className="h-5 w-5 text-purple-600 flex-shrink-0 mt-0.5" />
              <div>
                <div className="font-medium text-purple-900">No Scan Limits</div>
                <div className="text-sm text-purple-700">Build your network freely</div>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Check className="h-5 w-5 text-purple-600 flex-shrink-0 mt-0.5" />
              <div>
                <div className="font-medium text-purple-900">Simple Pricing</div>
                <div className="text-sm text-purple-700">One flat rate, no surprises</div>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Check className="h-5 w-5 text-purple-600 flex-shrink-0 mt-0.5" />
              <div>
                <div className="font-medium text-purple-900">Cancel Anytime</div>
                <div className="text-sm text-purple-700">No long-term commitment</div>
              </div>
            </div>
          </div>

          <div className="bg-purple-100 p-3 rounded-md mt-4">
            <p className="text-xs text-purple-800">
              ✨ Limited-time offer! Lock in this special pricing today.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Right: Payment Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Subscribe to Pro Connect
          </CardTitle>
          <div className="text-sm text-muted-foreground">
            Enter your payment details below to start your subscription. You'll be charged $7.99/month starting today.
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <PaymentElement 
              options={{
                layout: "tabs",
                wallets: {
                  applePay: 'auto',
                  googlePay: 'auto'
                }
              }} 
            />
            <div className="flex gap-3">
              <Link href="/billing">
                <Button variant="outline" className="flex-1" data-testid="button-back">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back
                </Button>
              </Link>
              <Button 
                type="submit" 
                disabled={!stripe || isLoading}
                className="flex-1 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700"
                data-testid="button-subscribe"
              >
                {isLoading ? 'Processing...' : 'Subscribe Now'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default function ProConnectCheckout() {
  const [clientSecret, setClientSecret] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadTimeout, setLoadTimeout] = useState(false);
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  useEffect(() => {
    // Set 30 second timeout for Elements loading
    const timeoutId = setTimeout(() => {
      if (!clientSecret) {
        setLoadTimeout(true);
        setIsLoading(false);
      }
    }, 30000);

    // Create subscription and get client secret
    apiRequest("POST", "/api/subscription/pro-connect", {})
      .then((res) => res.json())
      .then((data) => {
        clearTimeout(timeoutId);
        console.log('Pro Connect response:', data);
        
        if (data.clientSecret) {
          setClientSecret(data.clientSecret);
          setIsLoading(false);
          if (data.reused) {
            toast({
              title: "Resuming Setup",
              description: "Continue where you left off!",
            });
          }
        } else if (data.error) {
          setIsLoading(false);
          toast({
            title: "Subscription Failed",
            description: data.error,
            variant: "destructive"
          });
          setTimeout(() => setLocation('/billing'), 2000);
        } else {
          console.error('No clientSecret in response:', data);
          setIsLoading(false);
          toast({
            title: "Setup Issue",
            description: "Payment form couldn't be initialized. Please try again.",
            variant: "destructive"
          });
          setTimeout(() => setLocation('/billing'), 2000);
        }
      })
      .catch((error) => {
        clearTimeout(timeoutId);
        setIsLoading(false);
        console.error('Subscription creation error:', error);
        toast({
          title: "Subscription Failed",
          description: "Unable to initialize subscription. Please try again.",
          variant: "destructive"
        });
        setTimeout(() => setLocation('/billing'), 2000);
      });

    return () => clearTimeout(timeoutId);
  }, [toast, setLocation]);

  if (loadTimeout) {
    return (
      <div className="min-h-screen bg-secondary flex items-center justify-center p-4">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle className="text-destructive">Payment Form Timeout</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">
              We couldn't load the payment form. Check your connection and try again.
            </p>
            <div className="flex gap-3">
              <Link href="/billing" className="flex-1">
                <Button variant="outline" className="w-full">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Billing
                </Button>
              </Link>
              <Button 
                onClick={() => window.location.reload()} 
                className="flex-1"
                data-testid="button-retry"
              >
                Retry
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!clientSecret || isLoading) {
    return (
      <div className="min-h-screen bg-secondary flex items-center justify-center p-4">
        <div className="text-center">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Setting up Pro Connect...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-secondary p-4 pt-20 pb-24">
      <Elements stripe={stripePromise} options={{ clientSecret }}>
        <CheckoutForm />
      </Elements>
    </div>
  );
}
