import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import CustomerView from './CustomerView';
import OperatorView from './OperatorView';
import './index.css';

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<CustomerView />} />
        <Route path="/operator" element={<OperatorView />} />
      </Routes>
    </Router>
  );
}

export default App;
