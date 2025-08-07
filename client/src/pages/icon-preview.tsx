export default function IconPreview() {
  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-900 p-8 flex flex-col items-center justify-center">
      <h1 className="text-3xl font-bold mb-8 text-gray-900 dark:text-white">
        App Icon Preview
      </h1>
      
      <div className="bg-white dark:bg-gray-800 p-8 rounded-lg shadow-lg">
        <h2 className="text-xl mb-4 text-center text-gray-700 dark:text-gray-300">
          How it will look on phone home screen:
        </h2>
        
        {/* Icon at different sizes */}
        <div className="flex flex-col items-center gap-6">
          <div className="text-center">
            <div className="mb-2 text-sm text-gray-600">Large (192x192)</div>
            <img src="/icon.svg" alt="App Icon" className="w-48 h-48 mx-auto" />
          </div>
          
          <div className="text-center">
            <div className="mb-2 text-sm text-gray-600">Medium (96x96)</div>
            <img src="/icon.svg" alt="App Icon" className="w-24 h-24 mx-auto" />
          </div>
          
          <div className="text-center">
            <div className="mb-2 text-sm text-gray-600">Small (48x48)</div>
            <img src="/icon.svg" alt="App Icon" className="w-12 h-12 mx-auto" />
          </div>
        </div>
        
        {/* Description */}
        <div className="mt-8 p-4 bg-teal-50 dark:bg-teal-900/20 rounded-lg">
          <h3 className="font-semibold text-teal-800 dark:text-teal-200">Icon Features:</h3>
          <ul className="mt-2 text-sm text-teal-700 dark:text-teal-300 list-disc list-inside">
            <li>Teal background matching your app theme</li>
            <li>White business card with sample contact details</li>
            <li>Checkmark badge showing "scanned/verified" status</li>
            <li>Professional, recognizable design</li>
            <li>Scalable for all device sizes</li>
          </ul>
        </div>
      </div>
      
      <button 
        onClick={() => window.history.back()}
        className="mt-8 px-6 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700"
      >
        Back to App
      </button>
    </div>
  );
}